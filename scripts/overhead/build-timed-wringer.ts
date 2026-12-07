import type {
  AnyDriver,
  ArgsResult,
  ConfiguredDriver,
  RegisteredCommand,
  Wringer,
} from '../../packages/core/src/types.ts';
import { makeTimedRun } from './make-timed-run.ts';

// The registry with a timer around each call that drives the app: the run of a repo command or an
// action, and the run of a driver command. A built-in command, such as `done`, drives nothing and
// stays untimed.
export function buildTimedWringer(
  wringer: Wringer,
  onDriverTime: (elapsedMs: number) => void,
): Wringer {
  const commands = [...wringer.commands].map(([key, command]): [string, RegisteredCommand] => [
    key,
    command.kind === 'repo'
      ? {
          ...command,
          prepare: (raw) =>
            toTimedResult(command.prepare(raw), (prepared) => ({
              effect: prepared.effect,
              run: makeTimedRun(prepared.run, onDriverTime),
            })),
        }
      : command,
  ]);

  return {
    ...wringer,
    commands: new Map(commands),
    drivers: wringer.drivers.map((driver) => buildTimedDriver(driver, onDriverTime)),
  };
}

function toTimedResult<Prepared>(
  result: ArgsResult<Prepared>,
  toTimed: (prepared: Prepared) => Prepared,
): ArgsResult<Prepared> {
  return result.ok ? { ok: true, prepared: toTimed(result.prepared) } : result;
}

function buildTimedDriver(driver: AnyDriver, onDriverTime: (elapsedMs: number) => void): AnyDriver {
  return {
    ...driver,
    configure: (input) =>
      toTimedResult(driver.configure(input), (configured): ConfiguredDriver => ({
        ...configured,
        open: (parts) => {
          const opened = configured.open(parts);

          return {
            ...opened,
            prepare: (pathKey, raw) =>
              toTimedResult(opened.prepare(pathKey, raw), (prepared) => ({
                effect: prepared.effect,
                run: makeTimedRun(prepared.run, onDriverTime),
              })),
          };
        },
      })),
  };
}
