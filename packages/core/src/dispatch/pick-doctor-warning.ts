import type { Warning } from '../envelope/envelope.ts';
import type { DoctorState } from '../state/build-run-view.ts';

// The warning for a run whose doctor has not passed, or null once it has.
export function pickDoctorWarning(doctor: DoctorState, targetName: string): Warning | null {
  if (doctor === 'passed') {
    return null;
  }

  const hint = `Run \`doctor --target ${targetName}\`, and fix what it reports.`;

  return doctor === 'none'
    ? { code: 'no-doctor', message: 'The doctor has not run on this run.', hint }
    : { code: 'doctor-failed', message: 'The last doctor on this run failed.', hint };
}
