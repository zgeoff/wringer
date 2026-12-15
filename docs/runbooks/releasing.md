# Releasing

Publish a new package by hand before you add a trusted publisher. If a release stalls, check for an
open release pull request, a missing Git tag or a missing npm version. After a releasable change
reaches `main`, release-please runs once the checks, tests and pack job pass in the
[Main workflow](../../.github/workflows/main.yml). The push run for the release pull request's merge
can tag and publish the release once those same jobs pass.

## Set up GitHub releases

1. Before you add any npm trusted publishers, ask the repository owner to set the release GitHub
   App's client ID as the repository variable `RELEASE_APP_ID` and its private key as the secret
   `RELEASE_APP_PRIVATE_KEY`. Pushes from the App to the release branch trigger checks.
2. Ask the owner to allow deployments from `main` in the `release` environment and allow auto-merge
   in the repository. Check the release job on the next push to `main`.

## Publish a new package

You can add a trusted publisher only after the package exists on npm. You cannot replace a version
once npm accepts it. The first-publish script deletes any existing `.tgz` files in the package
folder.

1. Ask a maintainer with npm publish access to `@wringer` to check the package name and version on
   an up-to-date checkout of `main`. Have them run `bash scripts/first-publish.sh <folder>` from the
   repository root and complete any npm prompt.
2. If the publish result is unclear, check npm before retrying. If npm returns 404 right after a
   publish attempt, wait and check again. Continue once npm shows the version.
3. A new trusted publisher expires if CI takes more than two days to publish successfully. When
   GitHub release setup is ready, have a maintainer with npm package admin access add the trusted
   publisher using the settings in the first-publish script. Have them enable **Allow npm publish**.
4. Adding the package to release-please can trigger a release without further approval. After the
   publisher is ready, add the package to
   [the release-please config](../../release-please-config.json). Merge the change to `main` with
   the owner's approval.
5. Check that the first CI version reaches npm within two days of adding the trusted publisher. If
   the publisher expires, have the maintainer
   [replace it](https://docs.npmjs.com/trusted-publishers/#trusted-publisher-configuration-expiry).
   If the version has a release tag and npm still doesn't show it, follow
   [Retry an npm publish](#retry-an-npm-publish).

## When the release pull request stays open

The release job tries to merge after the checks pass on the current head. On timeout, it asks GitHub
to auto-merge only if GitHub Actions has reported checks and the base branch ruleset requires every
pending check. The next eligible push to `main` tries again if the pull request stays open.

1. Read the release job's log. If a check failed, fix the cause on `main` and let release-please
   update the pull request.
2. A manual merge can trigger a public release. If the pull request stays open after every check
   passes on the current head, get the owner's approval before merging.

## Recover when GitHub refuses to create a tag

If the release job reports a missing Workflows permission while creating a tag, get the release pull
request and its merge commit from the run. A later workflow change can leave the App unable to tag
that older commit.

1. A tag at the wrong commit can publish the wrong tarball. Ask the owner to use a credential with
   workflow access to create each missing GitHub release at the pull request's merge commit. Use the
   tag `@wringer/<folder>@<version>` and the notes for that version from the package changelog.
   Before using an existing tag, verify that it points at the merge commit.
2. If the owner completes only part of the release, resume with the GitHub releases that are still
   missing. Once all releases and tags are in place, replace `autorelease: pending` with
   `autorelease: tagged` on the pull request so release-please stops retrying the release.
3. For versions still missing from npm, follow [Retry an npm publish](#retry-an-npm-publish).

## Retry an npm publish

Some packages can reach npm before the publish job fails. The job skips versions that npm reports
and publishes a missing version only from a run at the release tag's commit. A later push can
trigger a run that tags an older merge without publishing the release.

1. Check each exact version on npm with `npm view @wringer/<folder>@<version> version`. After a
   recent publish, give npm time to show the version before retrying.
2. Fix the cause before retrying a publish. Open the **Main** push run for the tagged commit. Rerun
   failed jobs after a publish failure. If the publish job skipped the version before the tag
   existed, rerun the publish job. If GitHub canceled the run while queued or the packed artifact
   expired, rerun the whole workflow.
3. Verify each missing version on npm when the rerun finishes. If GitHub no longer allows a rerun,
   ask the owner to approve a new release with a new version.
