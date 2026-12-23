// Windows ignores the case of a name, and a copy of its environment holds `Path`, not `PATH`.
export function findEnvValue(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
  platform = process.platform,
): string | undefined {
  if (platform !== 'win32') {
    return env[name];
  }

  return Object.entries(env).find(([key]) => key.toUpperCase() === name.toUpperCase())?.[1];
}
