import { buildDoctorCommand } from '../builtins/build-doctor-command.ts';
import { buildExecCommand } from '../builtins/build-exec-command.ts';
import { buildLifecycleCommands } from '../builtins/build-lifecycle-commands.ts';
import { buildStateCommands } from '../builtins/build-state-commands.ts';
import { buildVerdictCommands } from '../builtins/build-verdict-commands.ts';
import { maxReadyTimeoutMs } from '../builtins/pick-ready-timeout-ms.ts';
import type { FeatureDefinition } from '../feature-definition.ts';
import type {
  ActionDefinition,
  AnyDriver,
  AnyDrivers,
  CheckDefinition,
  CommandSpec,
  HookHandlers,
  RegisteredCommand,
  RunnableRepoCheck,
  TargetDefinition,
  Wringer,
} from '../types.ts';
import { maxNameLength } from '../verdict/report-schema.ts';
import { WringerError } from '../wringer-error.ts';
import { buildActionCommand } from './build-action-command.ts';
import { buildRepoCheck } from './build-repo-check.ts';
import { buildRepoCommand } from './build-repo-command.ts';
import { findReservedArg } from './find-reserved-arg.ts';

export interface WringerOptions {
  readonly name: string;
  readonly stateDir?: string | undefined;
}

export interface WringerBuilder<Ds extends AnyDrivers> {
  readonly use: <const Added extends readonly AnyDriver[]>(
    ...drivers: Added
  ) => WringerBuilder<readonly [...Ds, ...Added]>;
  readonly target: (name: string, target: TargetDefinition<Ds>) => WringerBuilder<Ds>;
  readonly command: <Args, Data>(spec: CommandSpec<Args, Data, Ds>) => WringerBuilder<Ds>;
  readonly action: <Input, Data>(action: ActionDefinition<Input, Data, Ds>) => WringerBuilder<Ds>;
  readonly check: <Input, Data>(check: CheckDefinition<Input, Data, Ds>) => WringerBuilder<Ds>;
  readonly secret: (...envNames: readonly string[]) => WringerBuilder<Ds>;
  readonly feature: (...features: readonly FeatureDefinition[]) => WringerBuilder<Ds>;

  // Removed calls, kept so that a registry of an older version loads and `build` can say what to
  // change. Each takes any arguments, and `build` throws when one was called.
  readonly shared: (...removed: readonly unknown[]) => WringerBuilder<Ds>;
  readonly ignore: (...removed: readonly unknown[]) => WringerBuilder<Ds>;
  readonly gate: (...removed: readonly unknown[]) => WringerBuilder<Ds>;
  readonly hook: <Name extends keyof HookHandlers>(
    name: Name,
    handler: HookHandlers[Name],
  ) => WringerBuilder<Ds>;
  readonly build: () => Wringer;
}

// Each call returns a new builder. `build` adds the built-in commands, refuses a duplicate command
// path or target name, then freezes the registry.
export function createWringer(options: WringerOptions): WringerBuilder<readonly []> {
  return makeBuilder({
    options,
    drivers: [],
    targets: [],
    commands: [],
    checks: [],
    features: [],
    removedCalls: [],
    hooks: {},
    secrets: [],
  });
}

interface Parts {
  readonly options: WringerOptions;
  readonly drivers: readonly AnyDriver[];
  readonly targets: readonly (readonly [string, TargetDefinition])[];
  readonly commands: readonly ((driverNames: readonly string[]) => RegisteredCommand)[];
  readonly checks: readonly ((driverNames: readonly string[]) => RunnableRepoCheck)[];
  readonly features: readonly FeatureDefinition[];

  // The name of each removed builder call the registry made.
  readonly removedCalls: readonly string[];
  readonly hooks: Partial<HookHandlers>;
  readonly secrets: readonly string[];
}

function makeBuilder<Ds extends AnyDrivers>(parts: Parts): WringerBuilder<Ds> {
  return {
    // oxlint-disable-next-line zgeoff/function-verb -- the public builder API names this step `use`
    use: (...drivers) => makeBuilder({ ...parts, drivers: [...parts.drivers, ...drivers] }),
    target: (name, target) =>
      makeBuilder({ ...parts, targets: [...parts.targets, [name, target]] }),
    command: (spec) =>
      makeBuilder({
        ...parts,
        commands: [...parts.commands, (names) => buildRepoCommand(spec, spec.targets, names)],
      }),
    action: (action) =>
      makeBuilder({
        ...parts,
        commands: [...parts.commands, (names) => buildActionCommand(action, names)],
      }),
    check: (check) =>
      makeBuilder({ ...parts, checks: [...parts.checks, (names) => buildRepoCheck(check, names)] }),
    feature: (...features) => makeBuilder({ ...parts, features: [...parts.features, ...features] }),
    shared: () => makeBuilder({ ...parts, removedCalls: [...parts.removedCalls, '.shared()'] }),
    secret: (...envNames) => makeBuilder({ ...parts, secrets: [...parts.secrets, ...envNames] }),
    ignore: () => makeBuilder({ ...parts, removedCalls: [...parts.removedCalls, '.ignore()'] }),
    gate: () => makeBuilder({ ...parts, removedCalls: [...parts.removedCalls, '.gate()'] }),
    hook: (name, handler) => makeBuilder({ ...parts, hooks: { ...parts.hooks, [name]: handler } }),
    build: () => buildWringer(parts),
  };
}

export const defaultStateDir = '.wringer';

function buildWringer(parts: Parts): Wringer {
  const removed = collectRemovedUses(parts);

  if (removed.length > 0) {
    throw new WringerError('usage', {
      message: `The registry uses ${removed.join(', ')}, which this version of wringer removed with the gate, fingerprints and journeys.`,
      hint: 'Remove each one, and rewrite the feature files, as `guide create` says. `wringer-gunshi guide create` prints it without a registry.',
    });
  }

  const unplaced = parts.features.find(
    (feature) => !Object.hasOwn(feature, 'area') || feature.area.trim() === '',
  );

  if (unplaced !== undefined) {
    throw new WringerError('usage', {
      message: `The feature \`${unplaced.name}\` has no \`area\`, which the features file groups it under.`,
      hint: 'Give each feature an `area`, such as `Ordering`, as `guide create` says. `wringer-gunshi guide create` prints it without a registry.',
    });
  }

  if (parts.targets.length === 0) {
    throw new WringerError('usage', { message: 'A wringer CLI needs at least one target.' });
  }

  if (parts.options.name.length === 0 || parts.options.name.length > maxNameLength) {
    throw new WringerError('usage', {
      message: `The registry name \`${parts.options.name}\` must hold 1 to ${maxNameLength} characters.`,
      hint: 'Shorten the name.',
    });
  }

  const longName = [
    ...parts.features.map((feature) => ['feature', feature.name] as const),
    ...parts.targets.map(([name]) => ['target', name] as const),
  ].find(([, name]) => name.length > maxNameLength);

  if (longName !== undefined) {
    throw new WringerError('usage', {
      message: `The ${longName[0]} name \`${longName[1]}\` is longer than ${maxNameLength} characters.`,
      hint: 'Shorten the name.',
    });
  }

  const badReadyTimeout = parts.targets.find(
    ([, target]) =>
      target.mode === 'launch' &&
      target.readyTimeoutMs !== undefined &&
      !(
        Number.isInteger(target.readyTimeoutMs) &&
        target.readyTimeoutMs > 0 &&
        target.readyTimeoutMs <= maxReadyTimeoutMs
      ),
  );

  if (badReadyTimeout !== undefined) {
    throw new WringerError('usage', {
      message: `The target \`${badReadyTimeout[0]}\` sets a \`readyTimeoutMs\` outside 1 to ${maxReadyTimeoutMs} whole ms.`,
      hint: 'Set `readyTimeoutMs` to a whole number of ms in that range, or leave it unset for 120 000 ms.',
    });
  }

  const driverNames = parts.drivers.map((driver) => driver.name);

  // A run keys each driver's services by its name, so a second driver of one name would replace
  // the first one's services and leave them running past the run.
  const repeated = driverNames.find((name, index) => driverNames.indexOf(name) !== index);

  if (repeated !== undefined) {
    throw new WringerError('usage', {
      message: `Two drivers are named \`${repeated}\`.`,
      hint: 'Give each driver its own name.',
    });
  }

  const driverCommands = parts.drivers.flatMap((driver) =>
    driver.commands.map((info): RegisteredCommand => ({
      kind: 'driver',
      info,
      driver: driver.name,
    })),
  );

  // A driver command reaches its client through the run's services, so it cannot run without one.
  const runless = driverCommands.find((command) => command.info.needsRun === false);

  if (runless !== undefined) {
    throw new WringerError('usage', {
      message: `The driver command \`${runless.info.path.join(' ')}\` needs a run, because its client calls the run's services.`,
      hint: 'Leave `needsRun` unset on a driver command.',
    });
  }

  const checks = parts.checks.map((buildEntry) => buildEntry(driverNames));

  const ownCommands = [
    ...driverCommands,
    ...parts.commands.map((buildEntry) => buildEntry(driverNames)),
  ];

  const reserved = findReservedArg(ownCommands.map((command) => command.info));

  if (reserved !== undefined) {
    throw new WringerError('usage', {
      message: `The command \`${reserved.path}\` declares an argument \`${reserved.name}\`, which the global check flag keeps.`,
      hint: 'Rename the argument.',
    });
  }

  const targetNames = new Set(parts.targets.map(([name]) => name));

  const targetsHint = `List one or more of: ${[...targetNames].join(', ')}. Leave \`targets\` out to run on every target.`;

  for (const command of ownCommands) {
    const listed = command.kind === 'repo' ? command.targets : undefined;
    const unknown = listed?.find((name) => !targetNames.has(name));
    const path = command.info.path.join(' ');

    if (listed?.length === 0) {
      throw new WringerError('usage', {
        message: `The command \`${path}\` lists no \`targets\`.`,
        hint: targetsHint,
      });
    }

    if (unknown !== undefined) {
      throw new WringerError('usage', {
        message: `The command \`${path}\` lists the target \`${unknown}\` in \`targets\`, which the registry lacks.`,
        hint: targetsHint,
      });
    }
  }

  const registered = [
    ...buildLifecycleCommands(),
    ...buildStateCommands(),
    ...buildVerdictCommands(),
    buildDoctorCommand(),
    buildExecCommand(),
    ...ownCommands,
  ];

  return Object.freeze({
    name: parts.options.name,
    stateDir: parts.options.stateDir ?? defaultStateDir,
    drivers: Object.freeze([...parts.drivers]),
    targets: buildUniqueMap(parts.targets, 'target'),
    commands: buildUniqueMap(
      registered.map((command) => [command.info.path.join(' '), command] as const),
      'command',
    ),
    checks: Object.freeze(checks),
    features: Object.freeze([...parts.features]),
    hooks: Object.freeze({ ...parts.hooks }),
    secrets: Object.freeze([...parts.secrets]),
  });
}

const removedFeatureFields = ['entries', 'extra', 'paths', 'commands'];

// Each removed builder call the registry made, and each removed field a feature still holds, such
// as "the `paths` of feature `checkout`".
function collectRemovedUses(parts: Parts): readonly string[] {
  const fields = parts.features.flatMap((feature) =>
    removedFeatureFields
      .filter((field) => Object.hasOwn(feature, field))
      .map((field) => `the \`${field}\` of feature \`${feature.name}\``),
  );

  return [...new Set(parts.removedCalls.map((call) => `\`${call}\``)), ...fields];
}

function buildUniqueMap<Value>(
  entries: readonly (readonly [string, Value])[],
  kind: string,
): ReadonlyMap<string, Value> {
  const map = new Map<string, Value>();

  for (const [key, value] of entries) {
    if (map.has(key)) {
      throw new WringerError('usage', { message: `Two ${kind}s share the name \`${key}\`.` });
    }

    map.set(key, value);
  }

  return map;
}
