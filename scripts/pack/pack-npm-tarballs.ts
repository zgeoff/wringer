import { join } from 'node:path';
import { z } from 'zod';
import type { FileSystem } from '../ci/file-system.ts';
import { nodeFileSystem } from '../ci/node-file-system.ts';
import { runCheckedCommand } from '../ci/run-checked-command.ts';
import type { RunCommand } from '../ci/run-command.ts';
import { runCommand } from '../ci/run-command.ts';

export interface PackOptions {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly runCommand: RunCommand;
  readonly fileSystem: FileSystem;

  // The folder to write the tarballs to, one subfolder per package.
  readonly tarballsPath: string;

  // The step's output file; null writes no output.
  readonly outputPath: string | null;
}

// One entry of the `packed` output. The publish workflow checks `sha256` before it publishes.
export interface PackedTarball {
  readonly folder: string;
  readonly name: string;
  readonly version: string;

  // Relative to the tarballs folder.
  readonly file: string;
  readonly sha256: string;
}

export interface PackResult {
  readonly packed: readonly PackedTarball[];
  readonly skipped: readonly string[];
}

const manifestSchema = z.union([
  z.object({ name: z.string(), private: z.literal(true) }),
  z.object({ name: z.string(), version: z.string(), private: z.literal(false).optional() }),
]);

// Packs each public package with bun, which turns catalog: and workspace: ranges into exact
// versions. A package imports another's dist/ types, and bun install builds none, so it builds
// every package once, in dependency order, before the first pack.
export async function packNpmTarballs(options: Readonly<PackOptions>): Promise<PackResult> {
  await runCheckedCommand(options.runCommand, ['bun', 'run', '--filter', '*', 'build'], options);

  const packagesPath = join(options.cwd, 'packages');

  const folderNames = await options.fileSystem.readFolderNames(packagesPath);

  const folders = folderNames.toSorted();
  const packed: PackedTarball[] = [];
  const skipped: string[] = [];

  for (const folder of folders) {
    const packageManifestPath = join(packagesPath, folder, 'package.json');

    const manifestText = await options.fileSystem.readText(packageManifestPath);

    const manifest = manifestSchema.parse(JSON.parse(manifestText));

    if ('private' in manifest && manifest.private === true) {
      skipped.push(manifest.name);
    } else {
      const tarball = await packPackage(options, folder, manifest);

      packed.push(tarball);
    }
  }

  if (options.outputPath !== null) {
    await options.fileSystem.appendText(options.outputPath, `packed=${JSON.stringify(packed)}\n`);
  }

  return { packed, skipped };
}

type PublicManifest = Extract<z.infer<typeof manifestSchema>, { version: string }>;

async function packPackage(
  options: Readonly<PackOptions>,
  folder: string,
  manifest: PublicManifest,
): Promise<PackedTarball> {
  const destination = join(options.tarballsPath, folder);

  await options.fileSystem.createDirectory(destination);

  await runCheckedCommand(options.runCommand, ['bun', 'pm', 'pack', '--destination', destination], {
    ...options,
    cwd: join(options.cwd, 'packages', folder),
  });

  const entries = await options.fileSystem.readDirectory(destination);

  const files = entries.filter((entry) => entry.endsWith('.tgz'));
  const [file, ...extra] = files;

  if (file === undefined || extra.length > 0) {
    throw new Error(
      `expected one tarball for ${manifest.name} in ${destination}, found ${files.length}`,
    );
  }

  const bytes = await options.fileSystem.readBytes(join(destination, file));

  return {
    folder: `packages/${folder}`,
    name: manifest.name,
    version: manifest.version,
    file: `${folder}/${file}`,
    sha256: new Bun.CryptoHasher('sha256').update(bytes).digest('hex'),
  };
}

if (import.meta.main) {
  const tarballsPath = process.env['TARBALLS'];

  if (tarballsPath === undefined || tarballsPath === '') {
    throw new Error('TARBALLS is not set');
  }

  const result = await packNpmTarballs({
    cwd: process.cwd(),
    env: process.env,
    runCommand,
    fileSystem: nodeFileSystem,
    tarballsPath,
    outputPath: process.env['GITHUB_OUTPUT'] ?? null,
  });

  for (const name of result.skipped) {
    process.stdout.write(`skipping ${name}: private\n`);
  }

  for (const tarball of result.packed) {
    process.stdout.write(
      `packed ${tarball.name}@${tarball.version}: ${tarball.file} ${tarball.sha256}\n`,
    );
  }
}
