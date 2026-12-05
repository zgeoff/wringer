// Globs are root-relative, as `git ls-files` prints them, and match with Bun.Glob. A feature owns
// the folders and files its globs name, and its journey file.

// A path that one of these globs matches counts as no change, even where a feature's glob matches
// it too. Never `**/*.md`: the guide's markdown is read at run time.
export const ignoredPaths = [
  // 1. No runtime effect: prose, tests, and the example shop's skill, which only tests read.
  '*.md',
  'docs/**',
  '**/README.md',
  '**/CHANGELOG.md',
  '**/LICENSE',
  '**/*.test.ts',
  '**/e2e/**',
  'packages/shop-example/verify-shop/**',

  // 2. Build, lint, CI and editor wiring, which Bun never reads when it runs the source.
  '**/tsconfig*.json',
  'bunfig.toml',
  'knip.json',
  '.oxlintrc.json',
  '.oxfmtrc.json',
  '.formatignore',
  '.editorconfig',
  '.gitignore',
  '.gitleaks.toml',
  'commitlint.config.js',
  'lefthook.yml',
  'audit-ignores.json',
  'socket.yml',
  'review.json',
  'renovate.json',

  // Skills, except the verify skill's feature files, which an ignore glob would override. The glob
  // covers each skill folder not named `verify`, whether its name differs from `verify`, stops
  // short of it or runs past it, and the verify skill's own SKILL.md.
  '.agents/skills/{[!v]*/**/*,v/**/*,v[!e]*/**/*,ve/**/*,ve[!r]*/**/*,ver/**/*,ver[!i]*/**/*,veri/**/*,veri[!f]*/**/*,verif/**/*,verif[!y]*/**/*,verify?*/**/*,verify/SKILL.md}',
  '.agents/skills/verify/references/features.md',
  '.claude/**',
  '.codex/**',
  '.{github,lefthook}/**',
  'scripts/**',

  // 3. The files that Renovate and release-please change. A dependency bump merges on green CI,
  //    and the verify workflow skips the release pull request. Each package's manifest is named,
  //    never `**/package.json`, so a new package's manifest stays unmapped until you place it.
  'package.json',
  'packages/{browser,core,db,gunshi,http,mcp,shop-example,stream,terminal}/package.json',
  'bun.lock',
  '.bun-version',
  '.release-please-manifest.json',
  'release-please-config.json',

  // 5. Test doubles and helpers that only tests load.
  '**/test-utils/**',

  // 6. Files that a script generates, and the script that writes them.
  'packages/core/envelope.schema.json',
  'packages/core/scripts/write-envelope-schema.ts',
] as const;

// The code under every journey: the CLI, the core package and the shop app's wiring. A change here
// runs only the smoke journeys. Name each package here or in a feature, never with a glob over
// every package, so a new package stays unmapped until you place it.
const corePaths = [
  'packages/core/src/**',
  'packages/gunshi/src/**',

  // the example shop app that every journey starts, and the contract it serves
  'packages/shop-example/src/shop-app.ts',
  'packages/shop-example/src/shop-contract.ts',
] as const;

// The verify CLI's registries, their shared base and the files that run them. They drive and read
// the app and never shape it: the first smoke journey, which runs the CLI end to end, checks a
// change to them.
const verifyToolPaths = [
  'packages/shop-example/src/build-shop-base.ts',
  'packages/shop-example/src/create-shop-registry.ts',
  'packages/shop-example/src/create-wringer-registry.ts',
  'packages/shop-example/src/feature-files/build-feature-files.ts',
  'packages/shop-example/src/verify-shop.ts',
  'packages/shop-example/src/verify-wringer.ts',
] as const;

// The globs each feature owns, before the smoke journeys take the core paths and every other
// feature's globs too. A part of the shop app that one driver's journey alone uses belongs to that
// driver's feature.
const ownPaths = {
  'browser-driver': [
    'packages/browser/src/**',
    'packages/shop-example/src/shop-page.html',
    'packages/shop-example/src/shop-page.ts',
  ],
  'http-driver': ['packages/http/src/**'],
  'db-driver': ['packages/db/src/**'],
  'stream-driver': ['packages/stream/src/**'],
  'terminal-driver': [
    'packages/terminal/ghostty/**',
    'packages/terminal/scripts/**',
    'packages/terminal/src/**',
    'packages/shop-example/src/shop-clients/shop-tui.ts',
  ],
  'mcp-driver': ['packages/mcp/src/**', 'packages/shop-example/src/shop-clients/shop-mcp.ts'],

  // its package sits in the core paths
  core: [],
  cli: verifyToolPaths,
  guide: ['packages/gunshi/guide/**'],
} as const satisfies Record<string, readonly string[]>;

export type FeatureName = keyof typeof ownPaths;

// The journeys that run for a change to the core paths or to any feature's files: together they
// show that the CLI runs, and that the app starts and keeps a verdict. The first one also checks
// the verify tool.
export const smokeFeatures = ['cli', 'core'] as const satisfies readonly FeatureName[];
const [firstSmokeFeature] = smokeFeatures;

// The first smoke journey alone checks the verify tool, so the other smoke journeys leave its paths
// out.
const everyOwnPath = [
  ...new Set(
    Object.entries(ownPaths)
      .filter(([name]) => name !== firstSmokeFeature)
      .flatMap(([, paths]) => paths),
  ),
];

export function buildFeatureFiles(name: FeatureName): { readonly paths: readonly string[] } {
  const isSmoke = smokeFeatures.some((smokeName) => smokeName === name);
  const smokePaths = isSmoke ? [...corePaths, ...everyOwnPath] : [];

  return {
    paths: [
      ...new Set([
        ...ownPaths[name],
        ...smokePaths,
        `.agents/skills/verify/references/feature-${name}.md`,
      ]),
    ],
  };
}

// Each pattern that a brace group spells out: `packages/{fir,spruce}/**` reads as two globs.
function expandBraces(glob: string): string[] {
  const group = /\{(?<body>[^{}]*)\}/u.exec(glob);

  if (group?.groups?.['body'] === undefined) {
    return [glob];
  }

  return group.groups['body']
    .split(',')
    .flatMap((option) =>
      expandBraces(
        `${glob.slice(0, group.index)}${option}${glob.slice(group.index + group[0].length)}`,
      ),
    );
}

// Names each folder under `packages/` that no list places. A folder counts as placed only when a
// glob that starts with its own `packages/<name>/` folder matches one of its files, so a wildcard
// ignore such as `**/test-utils/**` never places a package.
export function getUnplacedPackages(
  trackedFiles: readonly string[],
  placedGlobs: readonly string[] = [
    ...corePaths,
    ...Object.values(ownPaths).flat(),
    ...ignoredPaths,
  ],
): string[] {
  const names = new Set(
    trackedFiles.flatMap((path) => {
      const [folder, name] = path.split('/');

      return folder === 'packages' && name !== undefined ? [name] : [];
    }),
  );

  return [...names].filter((name) => {
    const prefix = `packages/${name}/`;

    const globs = placedGlobs
      .flatMap((glob) => expandBraces(glob))
      .filter((glob) => glob.startsWith(prefix))
      .map((glob) => new Bun.Glob(glob));

    return !trackedFiles.some(
      (path) => path.startsWith(prefix) && globs.some((glob) => glob.match(path)),
    );
  });
}
