# Releasing

Publish a new package by hand before you add a trusted publisher. If a release stalls, check for an
open release pull request, a missing Git tag or a missing npm version. After a releasable change
reaches `main`, release-please runs once every earlier job in the
[Main workflow](../../.github/workflows/main.yml) passes or is skipped. After the release pull
request merges, the workflow waits for those jobs to pass or be skipped before it tags and publishes
the release.

## Set up GitHub releases

1. Ask the owner to install the release GitHub App on the repository with write access to Contents
   and Pull requests. Have the owner store the App's client ID in the repository variable
   `RELEASE_APP_ID` and its private key in the secret `RELEASE_APP_PRIVATE_KEY`. GitHub runs checks
   when the App pushes to the release branch.
2. Ask the owner to allow deployments from `main` in the `release` environment and allow auto-merge
   in the repository. Check the release job on the next push to `main`.

## Publish a new package

You can add a trusted publisher only after the package exists on npm. You cannot replace a version
once npm accepts it. The first-publish script deletes any existing `.tgz` files in the package
folder.

1. Ask a maintainer who can publish to `@wringer` to sign in with `npm login` and check the package
   name and version on an up-to-date checkout of `main`. Have the maintainer run
   `bash scripts/first-publish.sh <folder>` from the repository root and answer any npm prompts.
   Expect `published @wringer/<folder>@<version>`, followed by the trusted publisher settings.
2. If the publish result is unclear, check npm before retrying. If npm returns 404 right after a
   publish attempt, wait and check again. Continue once npm shows the version.
3. Once you've set up GitHub releases, ask a maintainer who can administer the package on npm to add
   the trusted publisher using the settings in the first-publish script. Have them enable **Allow
   npm publish**. A new trusted publisher expires unless CI publishes successfully within two days.
4. Adding the package to release-please can trigger a release without further approval. After the
   publisher is ready, add the package to
   [the release-please config](../../release-please-config.json). Merge the change to `main` with
   the owner's approval.
5. Check that CI publishes the first version to npm within two days of adding the trusted publisher.
   If the publisher expires, have the maintainer
   [replace it](https://docs.npmjs.com/trusted-publishers/#trusted-publisher-configuration-expiry).
   If the version has a release tag and npm still doesn't show it, follow
   [Retry an npm publish](#retry-an-npm-publish).

## When the release pull request stays open

The release job tries to merge after the checks pass on the pull request's latest commit. If the job
times out waiting for checks, it asks GitHub to auto-merge only if GitHub Actions has reported
checks and the base branch ruleset requires every pending check. If the pull request stays open, the
release job tries again on the next eligible push to `main`.

1. Read the release job's log. If a check failed, fix the cause on `main` and let release-please
   update the pull request.
2. A manual merge can trigger a public release. If the pull request stays open after every check
   passes on its latest commit, get the owner's approval before merging.

## Recover when GitHub refuses to create a tag

If the release job reports a missing Workflows permission while creating a tag, find the release
pull request in the job log. A tag at the wrong commit can publish the wrong tarball. Ask the owner
to run these commands from the repository using a credential with workflow access.

1. Read the pull request's merge commit. Expect its full SHA.

   ```bash
   gh pr view <pr-number> --json mergeCommit --jq .mergeCommit.oid
   ```

2. Verify that any existing tag points to the merge commit. Create each missing release with the
   notes for that version from the package changelog. Expect a release URL for each version.

   ```bash
   gh release create '@wringer/<folder>@<version>' --target <merge-commit> \
     --title '@wringer/<folder>@<version>' --notes-file <notes-file>
   ```

3. After all releases and tags are in place, mark the pull request tagged so release-please stops
   retrying.

   ```bash
   gh pr edit <pr-number> --remove-label 'autorelease: pending' --add-label 'autorelease: tagged'
   ```

4. For versions still missing from npm, follow [Retry an npm publish](#retry-an-npm-publish).

## Retry an npm publish

The publish job can fail after publishing some packages to npm. The job skips versions that npm
reports and publishes a missing version only from a run at the release tag's commit. A later push
can trigger a run that tags an older merge without publishing the release.

1. Check each exact version on npm with `npm view @wringer/<folder>@<version> version`. After a
   recent publish, give npm time to show the version before retrying.
2. Fix the cause before retrying a publish. Open the **Main** push run for the tagged commit. Rerun
   failed jobs after a publish failure. If the publish job skipped the version before the tag
   existed, rerun the publish job. If GitHub canceled the run while queued or the packed artifact
   expired, rerun the whole workflow.
3. Verify each missing version on npm when the rerun finishes. If GitHub no longer allows a rerun,
   ask the owner to approve a new release with a new version.
