type Env = Readonly<Record<string, string | undefined>>;

// The base with the overrides on top. Windows ignores the case of a name, so there an override also
// replaces a base name that differs only in case, such as `Path` for `PATH`.
export function mergeEnv(base: Env, overrides: Env, platform = process.platform): Env {
  if (platform !== 'win32') {
    return { ...base, ...overrides };
  }

  const replaced = new Set(Object.keys(overrides).map((name) => name.toUpperCase()));

  const kept = Object.entries(base).filter(([name]) => !replaced.has(name.toUpperCase()));

  return { ...Object.fromEntries(kept), ...overrides };
}
