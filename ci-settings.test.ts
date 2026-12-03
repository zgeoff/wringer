import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { z } from 'zod';

async function setupTest() {
  // The release jobs wait for every other job of main.yml, which are its test jobs.
  const releaseJobNames = new Set(['release', 'publish']);

  const settingsSchema = z.object({
    scripts: z.array(z.string()).min(1),
    'slow-tests': z.record(z.string(), z.unknown()),
  });

  const nameList = z.array(z.string());

  const jobSchema = z.object({
    if: z.string().optional(),
    needs: z.union([z.string(), nameList]).optional(),
  });

  const mainSchema = z.object({ jobs: z.record(z.string(), jobSchema) });
  const manifestSchema = z.object({ scripts: z.record(z.string(), z.string()) });

  const settingsText = await Bun.file(join(import.meta.dir, '.github/ci.yml')).text();
  const mainText = await Bun.file(join(import.meta.dir, '.github/workflows/main.yml')).text();
  const manifest: unknown = await Bun.file(join(import.meta.dir, 'package.json')).json();

  const settings = settingsSchema.parse(Bun.YAML.parse(settingsText));
  const main = mainSchema.parse(Bun.YAML.parse(mainText));
  const packageScripts = manifestSchema.parse(manifest);

  const jobs = Object.entries(main.jobs).map(([name, job]) => ({
    name,
    condition: job.if ?? '',
    terms: (job.if ?? '')
      .replaceAll(/^\$\{\{|\}\}$/gv, '')
      .split('&&')
      .map((term) => term.trim()),
    needs: [job.needs ?? []].flat(),
  }));

  return {
    listed: settings.scripts,
    slowTests: Object.keys(settings['slow-tests']),
    scriptNames: Object.keys(packageScripts.scripts),
    jobNames: jobs.map((job) => job.name),
    releaseJobNames,
    testJobNames: jobs.filter((job) => !releaseJobNames.has(job.name)).map((job) => job.name),
    releaseJobs: jobs.filter((job) => releaseJobNames.has(job.name)),
  };
}

test('it lists in .github/ci.yml only scripts that package.json holds', async () => {
  const ctx = await setupTest();

  expect(ctx.listed.filter((name) => !ctx.scriptNames.includes(name))).toStrictEqual([]);
});

test('it names in .github/ci.yml only slow tests that main.yml has a job for', async () => {
  const ctx = await setupTest();

  expect(ctx.slowTests.filter((name) => !ctx.jobNames.includes(name))).toStrictEqual([]);
});

test('it keeps no check script but check:docs', async () => {
  const ctx = await setupTest();

  expect(ctx.scriptNames.filter((name) => name.startsWith('check:'))).toStrictEqual(['check:docs']);
});

test('it runs each release job on a push only', async () => {
  const ctx = await setupTest();

  expect(ctx.releaseJobs.map((job) => job.name).toSorted()).toStrictEqual(
    [...ctx.releaseJobNames].toSorted(),
  );

  // The push check must be one of the terms that all hold, and nothing else may name the event:
  // no `||`, and no other comparison, group or `contains` call that admits a scheduled run.
  const pushTerm = "github.event_name == 'push'";

  expect(
    ctx.releaseJobs.filter(
      (job) =>
        !job.terms.includes(pushTerm) ||
        job.condition.includes('||') ||
        job.terms.some((term) => term !== pushTerm && term.includes('event_name')) ||
        job.condition.split('event_name').length !== 2,
    ),
  ).toStrictEqual([]);
});

test('it makes each release job wait for every test job', async () => {
  const ctx = await setupTest();

  const missing = ctx.releaseJobs.map((job) => ({
    job: job.name,
    missing: ctx.testJobNames.filter((name) => !job.needs.includes(name)),
  }));

  expect(missing.filter((entry) => entry.missing.length > 0)).toStrictEqual([]);
});
