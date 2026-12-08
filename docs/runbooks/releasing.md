# Releasing

release-please and the [`main` workflow](../../.github/workflows/main.yml) release each `@wringer/*`
package to npm on its own version. The workflow's release job calls the shared release-please
workflow of [zgeoff/tools](https://github.com/zgeoff/tools) at the commit the workflow pins, with
its merge input on. release-please opens one release pull request after a releasable commit lands on
`main`, with a version bump and a changelog for each package the commit changed, and the release job
merges it once its checks pass. The run of that pull request's merge tags each release, and its
publish job then publishes each released package with npm provenance, through the shared
`npm-publish.yml` workflow of `zgeoff/tools`, from tarballs that the run's pack job made. Both jobs
run only after every test job of the run passed or was skipped. Use this runbook for the steps the
tooling does not do: the one-time setup, the first publish of each new package, merging a release
pull request that the release job left open, and the recoveries a failed release needs. To see what
the shared workflows do, read them in zgeoff/tools.

## One-time setup

First publish each package once by hand, as [Publish a new package](#publish-a-new-package)
describes, because npm sets up trusted publishing only for a package that exists on the registry.
Finish these steps within 2 days of adding the trusted publisher in step 3 of Publish a new package:
you release the package from CI in its step 6, which needs the release job.

1. Set the release App's client ID as the `RELEASE_APP_ID` repo variable and its private key as the
   `RELEASE_APP_PRIVATE_KEY` secret, so the release pull request runs its checks.
2. In the repo's Settings, under Actions and then General, check "Allow GitHub Actions to create and
   approve pull requests". release-please needs it to open the release pull request.
3. Push or merge the next commit to `main`. Expect the `main` workflow's release job to run.

## Publish a new package

A package's first version goes out from a maintainer's machine, and CI publishes every later one.

1. Sign in to npm as an account that can publish under the `@wringer` scope:

   ```bash
   npm login
   npm whoami
   ```

   Expect `npm whoami` to print your npm username.

2. From the repo root, on an up-to-date `main`, run the first publish with the package's folder name
   under `packages/`:

   ```bash
   bash scripts/first-publish.sh <folder>
   ```

   Expect `published @wringer/<folder>@<version>`, followed by the trusted publisher settings. The
   script stops with `already exists on npm` when the package is on npm. `npm view` can answer 404
   for several minutes after a new package's first publish, so wait that long before you check the
   package or run the script again.

3. Open `https://www.npmjs.com/package/@wringer/<folder>/access` and add a trusted publisher for
   GitHub Actions with the settings the script printed, including the `release` environment. Expect
   the publisher listed on the access page.
4. Turn on "Allow npm publish" for the publisher. A publisher created after 3 September 2026 allows
   only `npm stage publish` without it, and the `main` workflow runs `npm publish`, so its publish
   fails with `ENEEDAUTH`. Expect the access page to show the publisher with npm publish allowed.
5. In [`release-please-config.json`](../../release-please-config.json), copy the `packages/core`
   entry for `packages/<folder>`, with `@wringer/<folder>` as its `component`, and merge that change
   to `main`. release-please opens a release pull request only for a package that the config lists.
   Add the entry only after step 4: the release job merges the package's first release pull request
   without waiting for you, and a publish with no trusted publisher fails.
6. Release the package from CI within 2 days. Expect the release job to merge the package's release
   pull request, and follow [Merge a release pull request](#merge-a-release-pull-request) when it
   leaves the pull request open. npm expires a trusted publisher that no publish uses within 2 days
   of its creation, and an expired one can no longer be used or edited.

## Merge a release pull request

The release job merges a release pull request once its checks pass. It leaves the pull request open
when a check fails, when GitHub reports the pull request as not mergeable, or when the checks run
longer than 15 minutes. After that wait, it turns on GitHub's auto-merge when the only check still
running is `pr / checks`, the check that the ruleset on `main` requires. The release job of the next
push to `main` tries the merge again. Merge a pull request that stays open yourself.

1. Find the open pull request from the `release-please--branches--main` branch. Its changes bump
   each released package's version and update its changelog. The release job adds a commit that
   syncs the lockfile and the formatting when the bump needs one.
2. Check that the pull request passes its checks. When a check fails, fix its cause on `main` first,
   and the release job updates the pull request. Then merge the pull request.
3. Expect a new `main` workflow run. Once its checks and tests pass, its release job tags
   `@wringer/<folder>@<version>` for each released package, and its publish job publishes them. The
   log of the publish job ends with each package's `npm publish`. A run that a newer push replaced
   while it waited never runs. The next run tags the release at the pull request's merge commit and
   publishes nothing for it, because the publish job publishes a version only from the run of the
   commit its tag points at. The next release carries those changes to npm.
4. Check the registry:

   ```bash
   npm view @wringer/<folder> version
   ```

   Expect the version you released. `npm view` can answer 404 for several minutes after a package's
   first publish, so run it again until it answers.

## Recover a release blocked by a workflow change

The release App's token has no Workflows permission, so GitHub refuses it a tag on a merge commit
that a change to `.github/workflows/` has left behind the head of `main`. The shared job then fails
before release-please runs, and the error shows the release pull request and its merge commit. It
fails on every later run until you tag each release with your own token, which holds the workflow
scope:

1. Read the merge commit of the release pull request:

   ```bash
   gh pr view <pr number> --repo zgeoff/wringer --json mergeCommit --jq .mergeCommit.oid
   ```

2. For each package the pull request released, create its release at that commit, with the version's
   section of the package's `CHANGELOG.md` as its notes:

   ```bash
   gh release create '@wringer/<folder>@<version>' --repo zgeoff/wringer --target <merge commit> --title '@wringer/<folder>@<version>' --notes-file <notes file>
   ```

3. Mark the pull request tagged, so release-please stops retrying it:

   ```bash
   gh pr edit <pr number> --repo zgeoff/wringer --remove-label 'autorelease: pending' --add-label 'autorelease: tagged'
   ```

4. Push or merge the next commit to `main`. Expect its run to pass, and its release job to run
   without the shared job's error.

## Republish a release that failed to publish

A release can tag and then fail in its publish job, such as on an npm outage. The publish job
publishes a version only from the run whose commit the release's tag points at, and skips a version
that `npm view` reports. `npm view` can answer 404 for several minutes after a package's first
publish, so wait that long after a publish before you republish.

1. Rerun the failed jobs of the run of the release pull request's merge commit:

   ```bash
   gh run rerun <run id> --repo zgeoff/wringer --failed
   ```

   A later push run publishes nothing for the release, because no tag points at its commit.

2. Watch the run:

   ```bash
   gh run watch --repo zgeoff/wringer
   ```

   Expect the publish job to publish each package, or to print
   `skipping @wringer/<folder>@<version>: already published` when npm holds that version.
