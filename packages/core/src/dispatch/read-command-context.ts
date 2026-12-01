import { findOwnValue } from '../find-own-value.ts';
import { getTarget } from '../registry/get-target.ts';
import { addEnvSecrets } from '../secrets/add-env-secrets.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { readRequiredRunSecrets, readRunSecrets } from '../secrets/read-run-secrets.ts';
import type { RunView } from '../state/build-run-view.ts';
import type { StatePort } from '../state/create-file-state.ts';
import type { Session, TargetDefinition, Wringer } from '../types.ts';
import { WringerError } from '../wringer-error.ts';
import { pickContextTarget } from './pick-context-target.ts';
import { journeyTargetVariable, pickJourneyTag } from './pick-journey-tag.ts';

export interface CommandContext {
  readonly targetName: string;
  readonly target: TargetDefinition;
  readonly run: RunView | undefined;
  readonly feature: string | null;
  readonly cursors: Readonly<Record<string, number>>;
}

export interface ContextSources {
  readonly state: StatePort;
  readonly session: Session;
  readonly secrets: SecretSet;
}

// Reads the target, the run and the feature a command acts on. The registry and process env
// sources go into the set first, so they scrub an error thrown while the command builds a driver
// config. The run's secrets file adds what the run's other processes kept.
export async function readCommandContext(
  wringer: Wringer,
  path: readonly string[],
  sources: ContextSources,
): Promise<CommandContext> {
  // With a declared source, a command that has a run reads the declared values from the run's
  // secrets file, so only a command with no run reads them from the process env.
  const hasSource = sources.session.declaredSecrets !== undefined;

  addEnvSecrets(sources.secrets, {
    declared: hasSource ? [] : wringer.secrets,
    env: sources.session.env,
  });

  // The upload token joins the set before any command runs, whatever its variable is named.
  for (const secret of wringer.hooks.upload?.readSecrets?.() ?? []) {
    sources.secrets.add(secret);
  }

  // A feature names a folder of the run, so only a feature of the map may reach a path; `use` checks
  // the feature it saves, and this checks the one a command passes.
  if (
    sources.session.feature !== undefined &&
    !wringer.features.some((feature) => feature.name === sources.session.feature)
  ) {
    throw new WringerError('usage', {
      message: `The feature map has no feature named ${sources.session.feature}.`,
      hint: 'Run `features` to list them.',
    });
  }

  const pointers = await sources.state.readPointers();

  const targetName = pickContextTarget({
    targetNames: [...wringer.targets.keys()],
    sessionTarget: sources.session.target,
    journeyTarget:
      pickJourneyTag(sources.session.env) === null
        ? undefined
        : sources.session.env[journeyTargetVariable],
    savedTarget: pointers.target,
    commandKey: path.join(' '),
  });

  const target = getTarget(wringer, targetName);
  const runID = findOwnValue(pointers.currentRun, targetName);
  const run = runID === undefined ? undefined : await sources.state.readRun(runID);

  if (hasSource && run === undefined) {
    addEnvSecrets(sources.secrets, { declared: wringer.secrets, env: sources.session.env });
  }

  if (run !== undefined) {
    const isLive = run.status === 'starting' || run.status === 'running';

    // `down` must still work on a run whose file is lost, and the file of an ended run is gone.
    const needsFile =
      hasSource && wringer.secrets.length > 0 && isLive && path.join(' ') !== 'down';

    await (needsFile ? readRequiredRunSecrets : readRunSecrets)(
      sources.state,
      sources.secrets,
      run.runID,
    );
  }

  return {
    targetName,
    target,
    run,
    feature: sources.session.feature ?? pointers.feature ?? null,

    // Saved cursors are offsets into one run's streams; another run's streams start over.
    cursors: runID !== undefined && pointers.cursorsRun === runID ? pointers.cursors : {},
  };
}
