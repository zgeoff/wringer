// setpriv asks the kernel to kill the app when the supervisor dies; hosts without setpriv, such as
// macOS, spawn without a guard. On Windows the app's job does the same.
export function buildLaunchGuard(setprivPath: string | null): readonly string[] {
  return setprivPath === null ? [] : ['setpriv', '--pdeathsig', 'KILL', '--'];
}
