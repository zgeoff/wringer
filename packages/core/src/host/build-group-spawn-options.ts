export interface GroupSpawnOptions {
  readonly detached: boolean;
  readonly windowsHide: boolean;
}

// The spawn options of a command that `openProcessGroup` takes. On Linux and macOS, `detached` makes
// the child lead a process group. On Windows it would leave the child with no console, and each
// console program the child starts would open a window, so the child gets a hidden console there.
export function buildGroupSpawnOptions(platform = process.platform): GroupSpawnOptions {
  return { detached: platform !== 'win32', windowsHide: true };
}
