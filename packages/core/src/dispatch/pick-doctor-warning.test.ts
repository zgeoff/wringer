import { expect, test } from 'bun:test';
import { pickDoctorWarning } from './pick-doctor-warning.ts';

test('it gives no warning once the doctor passed', () => {
  expect(pickDoctorWarning('passed', 'local')).toBeNull();
});

test.each([
  ['none', 'no-doctor', 'The doctor has not run on this run.'],
  ['failed', 'doctor-failed', 'The last doctor on this run failed.'],
] as const)('it warns for a doctor state of %s with %s', (doctor, code, message) => {
  expect(pickDoctorWarning(doctor, 'local')).toStrictEqual({
    code,
    message,
    hint: 'Run `doctor --target local`, and fix what it reports.',
  });
});
