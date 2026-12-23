# Changelog

## [0.8.5](https://github.com/zgeoff/wringer/compare/@wringer/core@0.8.4...@wringer/core@0.8.5) (2026-12-23)

### Features

- **core:** run local launch targets on windows
  ([#440](https://github.com/zgeoff/wringer/issues/440))
  ([f3b93a9](https://github.com/zgeoff/wringer/commit/f3b93a90f31732a05a2e93017313b76ec85e700a))

## [0.8.4](https://github.com/zgeoff/wringer/compare/@wringer/core@0.8.3...@wringer/core@0.8.4) (2026-12-23)

### Bug Fixes

- **core:** keep the hint of the error that crashed a run
  ([#437](https://github.com/zgeoff/wringer/issues/437))
  ([645e959](https://github.com/zgeoff/wringer/commit/645e9592959d7ab08221b99414e358c00efe84e5))

## [0.8.3](https://github.com/zgeoff/wringer/compare/@wringer/core@0.8.2...@wringer/core@0.8.3) (2026-12-22)

### Bug Fixes

- close leaks and over-masking in the secret scrubber
  ([#428](https://github.com/zgeoff/wringer/issues/428))
  ([124d117](https://github.com/zgeoff/wringer/commit/124d117685aa387859fa4bf67268e20a7cae3552))

## [0.8.2](https://github.com/zgeoff/wringer/compare/@wringer/core@0.8.1...@wringer/core@0.8.2) (2026-12-22)

### Bug Fixes

- **core:** keep failures, stops and warnings from getting lost
  ([#427](https://github.com/zgeoff/wringer/issues/427))
  ([37e4da6](https://github.com/zgeoff/wringer/commit/37e4da6cd05a9728af1be67092e2f2a0d11054a0))

## [0.8.1](https://github.com/zgeoff/wringer/compare/@wringer/core@0.8.0...@wringer/core@0.8.1) (2026-12-22)

### Bug Fixes

- **core:** end the stopped while it started message with one period
  ([#426](https://github.com/zgeoff/wringer/issues/426))
  ([4f131f5](https://github.com/zgeoff/wringer/commit/4f131f5f3783337b183e0956749d5dcd4b2be812))

## [0.8.0](https://github.com/zgeoff/wringer/compare/@wringer/core@0.7.4...@wringer/core@0.8.0) (2026-12-15)

### ⚠ BREAKING CHANGES

- **gunshi:** a usage error now words each problem as an issue of the envelope's `error.issues`,
  with the flag or positional it belongs to, and its `message` is that issue or a count of them.
  `hint` only names the `--help` command. Text mode prints each issue on its own line. A value given
  to `--help` or `--version` exits 2. A command may not declare an argument named `get`,
  `expectData`, `human` or `brief`; the adapter refuses it when it starts, where core refused the
  first two when the registry was built.

### Features

- **gunshi:** move to gunshi 1.0 and @zgeoff/gunshi-schema
  ([#385](https://github.com/zgeoff/wringer/issues/385))
  ([8a4a16a](https://github.com/zgeoff/wringer/commit/8a4a16a5fc772655d9d8b98cf625d928cd81fe67))

## [0.7.4](https://github.com/zgeoff/wringer/compare/@wringer/core@0.7.3...@wringer/core@0.7.4) (2026-12-11)

### Bug Fixes

- close the gaps agents hit while driving features
  ([#375](https://github.com/zgeoff/wringer/issues/375))
  ([27afbe5](https://github.com/zgeoff/wringer/commit/27afbe56ec71c6a8adeee6d1168568b0c2a3d59b))

## [0.7.3](https://github.com/zgeoff/wringer/compare/@wringer/core@0.7.2...@wringer/core@0.7.3) (2026-12-09)

### Features

- slim the verify skill to its check loop ([#373](https://github.com/zgeoff/wringer/issues/373))
  ([a6a3057](https://github.com/zgeoff/wringer/commit/a6a30573661b87e950d4c6a37df7013fd0ba907c))

## [0.7.2](https://github.com/zgeoff/wringer/compare/@wringer/core@0.7.1...@wringer/core@0.7.2) (2026-12-09)

### Bug Fixes

- name the length limit of done's claims in its help and refusal
  ([#371](https://github.com/zgeoff/wringer/issues/371))
  ([651d632](https://github.com/zgeoff/wringer/commit/651d632631af70e4d670775fcf8ee62eca12f604))

## [0.7.1](https://github.com/zgeoff/wringer/compare/@wringer/core@0.7.0...@wringer/core@0.7.1) (2026-12-07)

### Performance Improvements

- load playwright and the mcp sdk only in the supervisor
  ([#362](https://github.com/zgeoff/wringer/issues/362))
  ([7e77260](https://github.com/zgeoff/wringer/commit/7e77260173151e36c32fb3dc949cc9902460f58c))

## [0.7.0](https://github.com/zgeoff/wringer/compare/@wringer/core@0.6.0...@wringer/core@0.7.0) (2026-12-07)

### ⚠ BREAKING CHANGES

- a feature needs an `area`, and a feature file must be a map with the four sections. `features`
  returns each feature's `area`, and the index is a list under area headings, no longer a table. Run
  `wringer-gunshi guide create` for the upgrade steps.

### Features

- describe each feature as a map and check it with lint
  ([#360](https://github.com/zgeoff/wringer/issues/360))
  ([81ad5a2](https://github.com/zgeoff/wringer/commit/81ad5a2f10552374a30656328a86c64b97dda892))

## [0.6.0](https://github.com/zgeoff/wringer/compare/@wringer/core@0.5.0...@wringer/core@0.6.0) (2026-12-07)

### ⚠ BREAKING CHANGES

- `gate`, `journey run`, `judge`, fingerprints, pins, the `doctor-required` error and the `paths`,
  `unclaimed` and `journey` lint checks are removed. A feature keeps only `name` and `summary`:
  `build()` throws on `entries`, `extra`, `paths`, `commands`, `.shared()`, `.ignore()` and
  `.gate()`. `done` needs `--checked` or `--not-reached`, and no longer takes `--base`. `runVerify`
  no longer takes `registry`. Run `wringer-gunshi guide create` for the upgrade steps.

### Features

- make a verdict the agent's claim and remove the gate
  ([#357](https://github.com/zgeoff/wringer/issues/357))
  ([7162294](https://github.com/zgeoff/wringer/commit/71622942c77b197cfaa8845d89ecd9618ddd19a5))

## [0.5.0](https://github.com/zgeoff/wringer/compare/@wringer/core@0.4.5...@wringer/core@0.5.0) (2026-12-03)

### ⚠ BREAKING CHANGES

- `features --markdown` returns the whole features file, a title, a line and the table, with links
  relative to references/. @wringer/core exports renderFeaturesFile and featuresFile in place of
  renderFeatureTable. lint reads the table from references/features.md and no longer reads the
  wringer:features markers in SKILL.md. Upgrade a verify skill with `guide maintain`.

### Features

- keep the verify skill's feature table in references/features.md
  ([#330](https://github.com/zgeoff/wringer/issues/330))
  ([9e78433](https://github.com/zgeoff/wringer/commit/9e7843367348e9939328776868e07a87fd8c6471))

## [0.4.5](https://github.com/zgeoff/wringer/compare/@wringer/core@0.4.4...@wringer/core@0.4.5) (2026-12-02)

### Features

- add check flags and judge for journey scripts
  ([#320](https://github.com/zgeoff/wringer/issues/320))
  ([6d3df84](https://github.com/zgeoff/wringer/commit/6d3df84522de0258562ee492c53a8cad6d7c3a27))

## [0.4.4](https://github.com/zgeoff/wringer/compare/@wringer/core@0.4.3...@wringer/core@0.4.4) (2026-12-02)

### Bug Fixes

- **gate:** pass a stale verdict and show it in the report
  ([#322](https://github.com/zgeoff/wringer/issues/322))
  ([477bb92](https://github.com/zgeoff/wringer/commit/477bb9252b3e3087a9e184955696d9397b3d7396))

## [0.4.3](https://github.com/zgeoff/wringer/compare/@wringer/core@0.4.2...@wringer/core@0.4.3) (2026-12-01)

### Features

- **browser:** install a missing browser build when up starts a run
  ([#313](https://github.com/zgeoff/wringer/issues/313))
  ([470fd87](https://github.com/zgeoff/wringer/commit/470fd87be70d5400cc574f4f6bd8e21c5b213e7b))
- **core:** let a launch target set how long up waits for it
  ([#312](https://github.com/zgeoff/wringer/issues/312))
  ([cf288ac](https://github.com/zgeoff/wringer/commit/cf288acc81e953663ef4707dbb36049ab8e69066))

## [0.4.2](https://github.com/zgeoff/wringer/compare/@wringer/core@0.4.1...@wringer/core@0.4.2) (2026-11-28)

### Features

- **core:** flag a feature from the files its entries import
  ([#283](https://github.com/zgeoff/wringer/issues/283))
  ([7483c54](https://github.com/zgeoff/wringer/commit/7483c541b2b71904894d17721c5ad34a1cb3d292))

## [0.4.1](https://github.com/zgeoff/wringer/compare/@wringer/core@0.4.0...@wringer/core@0.4.1) (2026-11-21)

### Features

- **core:** default upload variable names; warn on local evidence
  ([#242](https://github.com/zgeoff/wringer/issues/242))
  ([f7b9b8d](https://github.com/zgeoff/wringer/commit/f7b9b8d68e49cddff503b8910edd81a2352081f0))

## [0.4.0](https://github.com/zgeoff/wringer/compare/@wringer/core@0.3.3...@wringer/core@0.4.0) (2026-11-21)

### ⚠ BREAKING CHANGES

- **core:** the publish data's pr is null for a dry run on a branch with no open PR.

### Features

- **core:** show one line per changed feature in the report
  ([#234](https://github.com/zgeoff/wringer/issues/234))
  ([bf3e817](https://github.com/zgeoff/wringer/commit/bf3e8177aa2f64bad1cfaf65047c71213f53d72c))
- **gunshi:** read declared secrets from a source once at up
  ([#237](https://github.com/zgeoff/wringer/issues/237))
  ([c152bbe](https://github.com/zgeoff/wringer/commit/c152bbecb0b299a8c5833b5d30e58d1fc9c18480))

### Bug Fixes

- **core:** fit the supervisor socket in a long tmpdir
  ([#228](https://github.com/zgeoff/wringer/issues/228))
  ([904bb06](https://github.com/zgeoff/wringer/commit/904bb06046fe9a1a6385666d6de5e0e24d2234b2))
- **core:** let publish --dry-run run with no open pr
  ([#231](https://github.com/zgeoff/wringer/issues/231))
  ([59d4d28](https://github.com/zgeoff/wringer/commit/59d4d28834f7513c988fa6ada3e986f33b008a64))
- **core:** link evidence on a plain-http file host
  ([#230](https://github.com/zgeoff/wringer/issues/230))
  ([430e5be](https://github.com/zgeoff/wringer/commit/430e5bec9a72b62404c194299cba7c9135ec405f))
- **core:** treat .yml as text evidence and refuse negated globs
  ([#233](https://github.com/zgeoff/wringer/issues/233))
  ([27c4f1e](https://github.com/zgeoff/wringer/commit/27c4f1e5f91e0092d52c9667c8d678be2d44c93b))
- remove the causes of the verify guide's mistake lists
  ([#224](https://github.com/zgeoff/wringer/issues/224))
  ([272c96e](https://github.com/zgeoff/wringer/commit/272c96ec0533cd90867dcdd4510f384f1f2e7bc4))

## [0.3.3](https://github.com/zgeoff/wringer/compare/@wringer/core@0.3.2...@wringer/core@0.3.3) (2026-11-20)

### Bug Fixes

- **core:** read moves before resetting ignored paths
  ([#218](https://github.com/zgeoff/wringer/issues/218))
  ([78e636f](https://github.com/zgeoff/wringer/commit/78e636fbc4110bdf40ec7b96d16b06eb34139c3e))

## [0.3.2](https://github.com/zgeoff/wringer/compare/@wringer/core@0.3.1...@wringer/core@0.3.2) (2026-11-20)

### Bug Fixes

- follow renames in the verify gate unmapped check
  ([#216](https://github.com/zgeoff/wringer/issues/216))
  ([845e9b9](https://github.com/zgeoff/wringer/commit/845e9b962cd96afc4ef8248aa3c1c5184bc92bab))

## [0.3.1](https://github.com/zgeoff/wringer/compare/@wringer/core@0.3.0...@wringer/core@0.3.1) (2026-11-14)

### Features

- **core:** let a doctor check skip the targets outside its list
  ([#159](https://github.com/zgeoff/wringer/issues/159))
  ([bffdd95](https://github.com/zgeoff/wringer/commit/bffdd957a82bcd3c9ef41ed9a93a277a1de5bebc))

### Bug Fixes

- **core:** remove the replaced run's secrets file on up
  ([#157](https://github.com/zgeoff/wringer/issues/157))
  ([3e7cbd5](https://github.com/zgeoff/wringer/commit/3e7cbd52f6cb8994e983a90b867a3890a0f127a9))

## [0.3.0](https://github.com/zgeoff/wringer/compare/@wringer/core@0.2.0...@wringer/core@0.3.0) (2026-11-14)

### ⚠ BREAKING CHANGES

- **core:** write and gate the version 2 data comment
- **core:** scrub every known secret at the sinks

### Features

- **core:** add a rest port for pull request descriptions
  ([ef0ed06](https://github.com/zgeoff/wringer/commit/ef0ed067dfe4bbfb1f71973d2b36dd4323deb3e4)),
  closes [#111](https://github.com/zgeoff/wringer/issues/111)
- **core:** add a writer for the report span of a pr description
  ([509c686](https://github.com/zgeoff/wringer/commit/509c6863eb65055a36dcab543114d8ea0680f11a)),
  closes [#110](https://github.com/zgeoff/wringer/issues/110)
- **core:** fail lint when no glob covers the registry file
  ([1aab324](https://github.com/zgeoff/wringer/commit/1aab32402d978c71d0d66a264b65bb726365e52b)),
  closes [#107](https://github.com/zgeoff/wringer/issues/107)
- **core:** list the features with their files from the cli
  ([e30234b](https://github.com/zgeoff/wringer/commit/e30234b7f78409f191d6866a25b57d813ff2ea7e)),
  closes [#120](https://github.com/zgeoff/wringer/issues/120)
- **core:** pin verdicts on a deployed target to its commit
  ([c1c53c2](https://github.com/zgeoff/wringer/commit/c1c53c2af964edfd5ed1db2f41c8e7fbd8cd05f2)),
  closes [#106](https://github.com/zgeoff/wringer/issues/106)
- **core:** plan the report's size within the comment budget
  ([63f611c](https://github.com/zgeoff/wringer/commit/63f611cba36097d80d090d10d8553d1bbb421c1e)),
  closes [#114](https://github.com/zgeoff/wringer/issues/114)
- **core:** publish the report into the pull request description
  ([ac4c455](https://github.com/zgeoff/wringer/commit/ac4c455f5c9600cb00b49aa4a2d739df78aadde6)),
  closes [#115](https://github.com/zgeoff/wringer/issues/115)
- **core:** read the changed paths and every fingerprint from one diff
  ([580bd96](https://github.com/zgeoff/wringer/commit/580bd96fc3fcfcba3890d4ab0c92f054503c17bb)),
  closes [#103](https://github.com/zgeoff/wringer/issues/103)
- **core:** render the journey report with no upload
  ([73e0183](https://github.com/zgeoff/wringer/commit/73e0183aaa05f5be8a9cc94897a33f03b5b642f8)),
  closes [#113](https://github.com/zgeoff/wringer/issues/113)
- **core:** scope each verdict to its own feature's files
  ([597a5f4](https://github.com/zgeoff/wringer/commit/597a5f41259b6e80cca83ee6fdfd7a97236e00cf)),
  closes [#104](https://github.com/zgeoff/wringer/issues/104)
- **core:** scrub every known secret at the sinks
  ([6c14eb0](https://github.com/zgeoff/wringer/commit/6c14eb05cfb599a4e156d8df04259ba1c19e206b)),
  closes [#108](https://github.com/zgeoff/wringer/issues/108)
- **core:** upload evidence through a generic file-host uploader
  ([cdf222e](https://github.com/zgeoff/wringer/commit/cdf222eb19a822ddf1ad415b0496e192e8e893db)),
  closes [#112](https://github.com/zgeoff/wringer/issues/112)
- **core:** write and gate the version 2 data comment
  ([b67decf](https://github.com/zgeoff/wringer/commit/b67decfe5401ba82ea663dd2b665ace26624955b)),
  closes [#105](https://github.com/zgeoff/wringer/issues/105)
- **scripts:** add a check that a pr carries a passing wringer report
  ([df0a7ce](https://github.com/zgeoff/wringer/commit/df0a7ce3701454d4c502c0b2a34079287477ba2c)),
  closes [#117](https://github.com/zgeoff/wringer/issues/117)
- take zod as a peer dependency in the published packages
  ([5d62c6d](https://github.com/zgeoff/wringer/commit/5d62c6def83a06c8be284967928dc3286099e92b)),
  closes [#130](https://github.com/zgeoff/wringer/issues/130)
- **verify:** write wringer's own verify skill
  ([c5cdb44](https://github.com/zgeoff/wringer/commit/c5cdb44842f0b41c88d1ff7e678b073a6b28f704)),
  closes [#124](https://github.com/zgeoff/wringer/issues/124)

### Bug Fixes

- **core:** fail up and attach when the supervisor exits before ready
  ([e7c602f](https://github.com/zgeoff/wringer/commit/e7c602f83c5d61af1fc060b1711ab522ac73bc34)),
  closes [#128](https://github.com/zgeoff/wringer/issues/128)
- **core:** release the app's output pipes when a stop gives up on them
  ([3c7c699](https://github.com/zgeoff/wringer/commit/3c7c699047c5d0854cb8ed0ea02aaa7043354f40)),
  closes [#127](https://github.com/zgeoff/wringer/issues/127)
- **core:** retry the removal of a test repo while late work writes
  ([b476aa4](https://github.com/zgeoff/wringer/commit/b476aa4872b9b86e70a43dd84707210046e36d5d)),
  closes [#135](https://github.com/zgeoff/wringer/issues/135)
- **core:** treat eperm on a macos group kill as a group that is gone
  ([47e65c4](https://github.com/zgeoff/wringer/commit/47e65c460e4d3493be3bd3079baa6fbb2ae407ca)),
  closes [#131](https://github.com/zgeoff/wringer/issues/131)

## [0.2.0](https://github.com/zgeoff/wringer/compare/@wringer/core@0.1.2...@wringer/core@0.2.0) (2026-11-12)

### ⚠ BREAKING CHANGES

- **core:** ignore no-effect paths and fail the gate on unmapped ones
  ([#99](https://github.com/zgeoff/wringer/issues/99))

### Features

- **core:** ignore no-effect paths and fail the gate on unmapped ones
  ([#99](https://github.com/zgeoff/wringer/issues/99))
  ([c781102](https://github.com/zgeoff/wringer/commit/c7811021a3b6eaaebd8e7dbcf65639315d85acf6))

## [0.1.2](https://github.com/zgeoff/wringer/compare/@wringer/core@0.1.1...@wringer/core@0.1.2) (2026-11-08)

### Features

- **gunshi:** add the build skill, its template and a lint command
  ([#80](https://github.com/zgeoff/wringer/issues/80))
  ([fa40f43](https://github.com/zgeoff/wringer/commit/fa40f434238b5548beedc2d1665665349588587c))

## [0.1.1](https://github.com/zgeoff/wringer/compare/@wringer/core@0.1.0...@wringer/core@0.1.1) (2026-11-07)

### Features

- **core:** add the envelope, run state, fingerprint and exec hosts
  ([#33](https://github.com/zgeoff/wringer/issues/33))
  ([efe485a](https://github.com/zgeoff/wringer/commit/efe485a92c127ae33b084eb787854f95d518af2b))
- **core:** add the registry, read-only targets, supervisor and commands
  ([#34](https://github.com/zgeoff/wringer/issues/34))
  ([9cdd3e5](https://github.com/zgeoff/wringer/commit/9cdd3e5d50733dc7b94e074af8ebfc5c78b9dce9))
- **gunshi:** add the verify cli adapter ([#35](https://github.com/zgeoff/wringer/issues/35))
  ([ecd78dd](https://github.com/zgeoff/wringer/commit/ecd78ddaeeb2ddc5a033ea5b54038027b8779a7e))
- **stream,browser:** add the stream and browser drivers
  ([#38](https://github.com/zgeoff/wringer/issues/38))
  ([88ed290](https://github.com/zgeoff/wringer/commit/88ed290d40bea5e68ccbfc2fc836cb03224a8089))

## 0.1.0 (2026-10-31)

### Features

- set up the workspace toolchain and the core package
  ([#1](https://github.com/zgeoff/wringer/issues/1))
  ([8a3cc07](https://github.com/zgeoff/wringer/commit/8a3cc0750e7633911e55c488c23cb4dddb03f98d))
