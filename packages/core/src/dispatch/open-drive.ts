import { join } from 'node:path';
import { createEvidenceWriter } from '../evidence/create-evidence-writer.ts';
import type { EvidenceFiles } from '../file-system/types.ts';
import type { Access } from '../host/host.ts';
import { makeDriverExec } from '../host/make-driver-exec.ts';
import { makeFence } from '../host/make-fence.ts';
import { makeRepoExec } from '../host/make-repo-exec.ts';
import { buildServiceKey } from '../launch/build-service-key.ts';
import { collectDriverConfigs } from '../registry/collect-driver-configs.ts';
import type { SecretSet } from '../secrets/create-secret-set.ts';
import { makeLearnedSecretCollector } from '../secrets/make-learned-secret-collector.ts';
import type { RunView } from '../state/build-run-view.ts';
import type {
  Drive,
  Emit,
  OpenedDriver,
  SecretCollector,
  SupervisorPort,
  TargetDefinition,
  Wringer,
} from '../types.ts';
import { WringerError } from '../wringer-error.ts';
import { buildRunHandle } from './build-run-handle.ts';

export interface DriveRequest {
  readonly wringer: Wringer;
  readonly root: string;
  readonly stateDir: string;
  readonly targetName: string;
  readonly target: TargetDefinition;
  readonly access: Access;
  readonly hint: string;
  readonly run: RunView;
  readonly feature: string | null;
  readonly cursors: Readonly<Record<string, number>>;
  readonly signal: AbortSignal;

  // When `signal` fires, in ms since the epoch on the `now` clock.
  readonly deadlineAt: number;
  readonly now: () => Date;
  readonly emit: Emit;
  readonly files: EvidenceFiles;
  readonly callSupervisor: SupervisorPort['call'];
  readonly secrets: SecretSet;

  // Adds a value a driver learns at runtime to the set, and keeps it for the run's later commands.
  readonly collectSecret: SecretCollector['add'];
}

export const unassignedFeature = 'unassigned';

// Every client and exec handed to a command body goes through the fence for `access`, so a body
// that writes on a read-only target is refused at the call, whatever the command declared.
export function openDrive(request: DriveRequest): Drive {
  const run = buildRunHandle(request.stateDir, request.run.runID);

  const evidence = createEvidenceWriter({
    root: request.root,
    directory: join(run.paths.features, request.feature ?? unassignedFeature),
    now: request.now,
    files: request.files,
    secrets: request.secrets,
  });

  const execOptions = {
    host: request.target.host,
    access: request.access,
    hint: request.hint,
    signal: request.signal,
  };

  const fence = makeFence({ access: request.access, hint: request.hint });

  const entries = collectDriverConfigs(request.wringer, request.target, {
    target: request.targetName,
    endpoints: request.run.endpoints,
    run,
  });

  for (const entry of entries) {
    for (const secret of entry.configured.collectSecrets()) {
      request.secrets.add(secret);
      request.collectSecret({ name: secret.name, value: secret.value });
    }
  }

  const collectLearned = makeLearnedSecretCollector(request.wringer, request.collectSecret);

  const drivers = new Map<string, OpenedDriver>(
    entries.map((entry) => [
      entry.name,
      entry.configured.open({
        target: request.targetName,
        access: request.access,
        endpoints: request.run.endpoints,
        run,
        exec: makeDriverExec(execOptions),
        evidence: evidence.writer,
        cursors: request.cursors,
        signal: request.signal,
        timeLeftMs: () => Math.max(0, request.deadlineAt - request.now().getTime()),
        fence,
        secrets: { add: collectLearned },
        service: (service) => ({
          call: (method, args) =>
            request.callSupervisor({
              socket: getSocket(request.run),
              request: {
                service: buildServiceKey(entry.name, service),
                method,
                args,
                deadlineAt: request.deadlineAt,
              },
              signal: request.signal,
            }),
        }),
      }),
    ]),
  );

  const clients = Object.fromEntries(
    request.wringer.drivers.map((driver) => [
      driver.name,
      drivers.get(driver.name)?.client ?? buildMissingClient(driver.name, request.targetName),
    ]),
  );

  return {
    drivers,
    evidence: evidence.collected,
    ctx: {
      target: request.targetName,
      access: request.access,
      feature: request.feature,
      endpoints: request.run.endpoints,
      drivers: clients,
      exec: makeRepoExec(execOptions),
      evidence: evidence.writer,
      signal: request.signal,
      emit: request.emit,
    },
  };
}

function getSocket(run: RunView): string {
  if (run.supervisor === null) {
    throw new WringerError('not-running', {
      message: 'The run has no supervisor.',
      hint: 'Run `up --restart`, or `attach` again, to start a new run.',
    });
  }

  return run.supervisor.socket;
}

// A target that gives a driver no config still gets an entry for it, so repo code typed against
// every driver reaches a clear refusal at the first call instead of reading undefined.
function buildMissingClient(driver: string, target: string): unknown {
  return new Proxy(
    {},
    {
      get: () => {
        throw new WringerError('usage', {
          message: `Target ${target} gives the ${driver} driver no config.`,
          hint: `Add a ${driver} entry to the drivers of target ${target}.`,
        });
      },
    },
  );
}
