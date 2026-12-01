import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const buildSchema = z.object({
  name: z.string(),
  revision: z.string(),
  browserVersion: z.string(),
});

const browsersSchema = z.object({ browsers: z.array(buildSchema) });

// The build the copy's CLI installs and its launch looks for, as the copy's list of builds names it.
export async function readHeadlessShellBuild(browsersPath: string): Promise<string> {
  const text = await readFile(browsersPath, 'utf8');

  const parsed = browsersSchema.parse(JSON.parse(text));
  const build = parsed.browsers.find((entry) => entry.name === 'chromium-headless-shell');

  return build === undefined
    ? 'chromium-headless-shell'
    : `chromium-headless-shell ${build.browserVersion} (revision ${build.revision})`;
}
