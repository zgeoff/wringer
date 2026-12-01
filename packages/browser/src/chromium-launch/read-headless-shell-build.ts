import { readFile } from 'node:fs/promises';
import { z } from 'zod';

// Only some builds name a browser version; ffmpeg, for one, has none.
const buildSchema = z.object({
  name: z.string(),
  revision: z.string(),
  browserVersion: z.string().optional(),
});

const browsersSchema = z.object({ browsers: z.array(buildSchema) });

// The build the copy's CLI installs and its launch looks for, as the copy's list of builds names it.
// A list this cannot read leaves the build's bare name.
export async function readHeadlessShellBuild(browsersPath: string): Promise<string> {
  const text = await readFile(browsersPath, 'utf8');

  const parsed = browsersSchema.safeParse(JSON.parse(text));
  const build = parsed.data?.browsers.find((entry) => entry.name === 'chromium-headless-shell');

  if (build === undefined) {
    return 'chromium-headless-shell';
  }

  return build.browserVersion === undefined
    ? `chromium-headless-shell (revision ${build.revision})`
    : `chromium-headless-shell ${build.browserVersion} (revision ${build.revision})`;
}
