import {
  dispatch,
  journeyIDVariable,
  supervisorCommandName,
  writeJourneyFailureLog,
} from '@wringer/core';
import type {
  DeclaredSecretSource,
  PullRequestHost,
  RepoHost,
  StatePort,
  SupervisorPort,
  Wringer,
  WringerError,
} from '@wringer/core';
import { parseArgs } from 'gunshi';
import { match } from 'ts-pattern';
import type { Invocation } from './gunshi-commands/build-gunshi-commands.ts';
import { pickCLIOutcome } from './invocation/pick-cli-outcome.ts';
import type { ParsedInvocation } from './invocation/pick-cli-outcome.ts';
import { pickDispatchPlan } from './invocation/pick-dispatch-plan.ts';
import { resolveInvocation } from './invocation/resolve-invocation.ts';
import { scrubParsedInvocation } from './invocation/scrub-parsed-invocation.ts';
import { buildFailureEnvelope } from './output/build-failure-envelope.ts';
import { formatDataValue } from './output/format-data-value.ts';
import { pickOutputMode } from './output/pick-output-mode.ts';
import type { OutputMode } from './output/pick-output-mode.ts';
import { renderEnvelope } from './output/render-envelope.ts';
import { renderHumanEvent } from './output/render-human-event.ts';

interface RepoPorts {
  readonly state: StatePort;
  readonly repoHost: RepoHost;
  readonly pullRequests: PullRequestHost;
  readonly supervisor: SupervisorPort;
}

interface SupervisorFlags {
  // True when `up` read the declared secrets from a source.
  readonly readsDeclaredFromRun: boolean;
}

export interface CLIPorts {
  readonly argv: readonly string[];
  readonly cwd: string;
  readonly isTTY: boolean;
  readonly isAgent: boolean;

  // The process environment, whose secret-looking values every command scrubs from what it writes.
  readonly env: Readonly<Record<string, string | undefined>>;

  // Where `up` reads the values of the registry's declared secrets once, in place of `env`.
  readonly declaredSecrets?: DeclaredSecretSource | undefined;
  readonly writeStdout: (text: string) => void;

  // Under `--get`, the envelope and the events go here, and stdout holds only the value.
  readonly writeStderr: (text: string) => void;
  readonly readRepoRoot: (cwd: string) => Promise<string | WringerError>;
  readonly openRepo: (root: string) => RepoPorts;
  readonly runSupervisor: (
    wringer: Wringer,
    argv: readonly string[],
    options: SupervisorFlags,
  ) => Promise<void>;
}

// Every invocation ends in one envelope and an exit code, whatever failed: gunshi's parse, the
// repo root, or the command. The hidden supervisor command is the exception: it writes no envelope.
export async function runCLI(wringer: Wringer, ports: CLIPorts): Promise<number> {
  const [first, ...rest] = ports.argv;

  if (first === supervisorCommandName) {
    await ports.runSupervisor(wringer, rest, {
      readsDeclaredFromRun: ports.declaredSecrets !== undefined,
    });

    return 0;
  }

  const tokens = parseArgs([...ports.argv]);
  const mode = pickOutputMode({ tokens, isTTY: ports.isTTY, isAgent: ports.isAgent });

  const resolved = await resolveInvocation(wringer, ports.argv);

  const parsed = scrubParsedInvocation(resolved, wringer, ports.env);
  const outcome = pickCLIOutcome(parsed, mode);

  if (outcome.kind === 'dispatch') {
    return dispatchInvocation(wringer, ports, mode, outcome.invocation);
  }

  if (parsed.kind === 'failed') {
    await writeParseFailureLog(wringer, ports, parsed);
  }

  // A failed parse under `--get` keeps stdout empty, so a shell capture of it holds no envelope.
  const getsValue = tokens.some((token) => token.kind === 'option' && token.name === 'get');
  const write = getsValue && outcome.exitCode !== 0 ? ports.writeStderr : ports.writeStdout;

  write(outcome.text);

  return outcome.exitCode;
}

async function dispatchInvocation(
  wringer: Wringer,
  ports: CLIPorts,
  mode: OutputMode,
  invocation: Invocation,
): Promise<number> {
  const root = await ports.readRepoRoot(ports.cwd);

  const writeEnvelope =
    invocation.globals.get === undefined ? ports.writeStdout : ports.writeStderr;

  const plan = pickDispatchPlan(invocation, root);

  if (plan.kind === 'refuse') {
    writeEnvelope(renderEnvelope(plan.envelope, mode));

    return plan.exitCode;
  }

  const repo = ports.openRepo(plan.root);

  const result = await dispatch(wringer, invocation.path, invocation.raw, {
    root: plan.root,
    state: repo.state,
    repoHost: repo.repoHost,
    pullRequests: repo.pullRequests,
    supervisor: repo.supervisor,
    env: ports.env,
    declaredSecrets: ports.declaredSecrets,
    target: invocation.globals.target,
    feature: invocation.globals.feature,
    timeoutMs: invocation.globals.timeoutMs,
    get: invocation.globals.get,
    expectData: invocation.globals.expectData,
    output: {
      writeLine: (line) => {
        writeEnvelope(renderEvent(line, mode));
      },
    },
  });

  writeEnvelope(renderEnvelope(result.envelope, mode));

  if (result.got !== null) {
    ports.writeStdout(`${formatDataValue(result.got.value)}\n`);
  }

  return result.exitCode;
}

// `--brief` prints one line, so the progress events before the envelope are left out.
function renderEvent(line: string, mode: OutputMode): string {
  return match(mode)
    .with('json', () => `${line}\n`)
    .with('human', () => renderHumanEvent(line))
    .with('brief', () => '')
    .exhaustive();
}

// A journey's call that fails before dispatch still reaches the run's log, so `journey run` reads
// why the script stopped. Outside a journey, or outside a repo, it logs nothing.
async function writeParseFailureLog(
  wringer: Wringer,
  ports: CLIPorts,
  failed: Extract<ParsedInvocation, { kind: 'failed' }>,
): Promise<void> {
  if (ports.env[journeyIDVariable] === undefined) {
    return;
  }

  const root = await ports.readRepoRoot(ports.cwd);

  if (typeof root !== 'string') {
    return;
  }

  await writeJourneyFailureLog(wringer, buildFailureEnvelope(failed.command, failed.error), {
    state: ports.openRepo(root).state,
    env: ports.env,
    now: new Date(),
  });
}
