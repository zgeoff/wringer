# Changelog

## [0.8.7](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.8.6...@wringer/gunshi@0.8.7) (2026-12-23)

### Features

- **core:** run local launch targets on windows
  ([#440](https://github.com/zgeoff/wringer/issues/440))
  ([f3b93a9](https://github.com/zgeoff/wringer/commit/f3b93a90f31732a05a2e93017313b76ec85e700a))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.8.5
    - @wringer/http bumped to 0.2.6
  - peerDependencies
    - @wringer/core bumped to 0.8.5

## [0.8.6](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.8.5...@wringer/gunshi@0.8.6) (2026-12-23)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.8.4
    - @wringer/http bumped to 0.2.5
  - peerDependencies
    - @wringer/core bumped to 0.8.4

## [0.8.5](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.8.4...@wringer/gunshi@0.8.5) (2026-12-22)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.8.3
    - @wringer/http bumped to 0.2.4
  - peerDependencies
    - @wringer/core bumped to 0.8.3

## [0.8.4](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.8.3...@wringer/gunshi@0.8.4) (2026-12-22)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.8.2
    - @wringer/http bumped to 0.2.3
  - peerDependencies
    - @wringer/core bumped to 0.8.2

## [0.8.3](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.8.2...@wringer/gunshi@0.8.3) (2026-12-22)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.8.1
    - @wringer/http bumped to 0.2.2
  - peerDependencies
    - @wringer/core bumped to 0.8.1

## [0.8.2](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.8.1...@wringer/gunshi@0.8.2) (2026-12-22)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/http bumped to 0.2.1

## [0.8.1](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.8.0...@wringer/gunshi@0.8.1) (2026-12-22)

### Bug Fixes

- **gunshi:** let --no-human and --no-brief turn the format flags off
  ([#417](https://github.com/zgeoff/wringer/issues/417))
  ([d8b125d](https://github.com/zgeoff/wringer/commit/d8b125d87a87402f91210bd19aafbbf846126649))

## [0.8.0](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.7.5...@wringer/gunshi@0.8.0) (2026-12-15)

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

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.8.0
    - @wringer/http bumped to 0.2.0
  - peerDependencies
    - @wringer/core bumped to 0.8.0

## [0.7.5](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.7.4...@wringer/gunshi@0.7.5) (2026-12-11)

### Bug Fixes

- close the gaps agents hit while driving features
  ([#375](https://github.com/zgeoff/wringer/issues/375))
  ([27afbe5](https://github.com/zgeoff/wringer/commit/27afbe56ec71c6a8adeee6d1168568b0c2a3d59b))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.7.4
    - @wringer/http bumped to 0.1.20
  - peerDependencies
    - @wringer/core bumped to 0.7.4

## [0.7.4](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.7.3...@wringer/gunshi@0.7.4) (2026-12-09)

### Features

- slim the verify skill to its check loop ([#373](https://github.com/zgeoff/wringer/issues/373))
  ([a6a3057](https://github.com/zgeoff/wringer/commit/a6a30573661b87e950d4c6a37df7013fd0ba907c))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.7.3
    - @wringer/http bumped to 0.1.19
  - peerDependencies
    - @wringer/core bumped to 0.7.3

## [0.7.3](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.7.2...@wringer/gunshi@0.7.3) (2026-12-09)

### Bug Fixes

- name the length limit of done's claims in its help and refusal
  ([#371](https://github.com/zgeoff/wringer/issues/371))
  ([651d632](https://github.com/zgeoff/wringer/commit/651d632631af70e4d670775fcf8ee62eca12f604))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.7.2
    - @wringer/http bumped to 0.1.18
  - peerDependencies
    - @wringer/core bumped to 0.7.2

## [0.7.2](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.7.1...@wringer/gunshi@0.7.2) (2026-12-09)

### Features

- **gunshi:** give the verify template a conventions block
  ([#364](https://github.com/zgeoff/wringer/issues/364))
  ([7754738](https://github.com/zgeoff/wringer/commit/77547383feda8aa6f239ddf9beee526b11d0bec4))

## [0.7.1](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.7.0...@wringer/gunshi@0.7.1) (2026-12-07)

### Performance Improvements

- load playwright and the mcp sdk only in the supervisor
  ([#362](https://github.com/zgeoff/wringer/issues/362))
  ([7e77260](https://github.com/zgeoff/wringer/commit/7e77260173151e36c32fb3dc949cc9902460f58c))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.7.1
    - @wringer/http bumped to 0.1.17
  - peerDependencies
    - @wringer/core bumped to 0.7.1

## [0.7.0](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.6.0...@wringer/gunshi@0.7.0) (2026-12-07)

### ⚠ BREAKING CHANGES

- a feature needs an `area`, and a feature file must be a map with the four sections. `features`
  returns each feature's `area`, and the index is a list under area headings, no longer a table. Run
  `wringer-gunshi guide create` for the upgrade steps.

### Features

- describe each feature as a map and check it with lint
  ([#360](https://github.com/zgeoff/wringer/issues/360))
  ([81ad5a2](https://github.com/zgeoff/wringer/commit/81ad5a2f10552374a30656328a86c64b97dda892))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.7.0
    - @wringer/http bumped to 0.1.16
  - peerDependencies
    - @wringer/core bumped to 0.7.0

## [0.6.0](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.5.0...@wringer/gunshi@0.6.0) (2026-12-07)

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

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.6.0
    - @wringer/http bumped to 0.1.15
  - peerDependencies
    - @wringer/core bumped to 0.6.0

## [0.5.0](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.4.4...@wringer/gunshi@0.5.0) (2026-12-03)

### ⚠ BREAKING CHANGES

- `features --markdown` returns the whole features file, a title, a line and the table, with links
  relative to references/. @wringer/core exports renderFeaturesFile and featuresFile in place of
  renderFeatureTable. lint reads the table from references/features.md and no longer reads the
  wringer:features markers in SKILL.md. Upgrade a verify skill with `guide maintain`.

### Features

- keep the verify skill's feature table in references/features.md
  ([#330](https://github.com/zgeoff/wringer/issues/330))
  ([9e78433](https://github.com/zgeoff/wringer/commit/9e7843367348e9939328776868e07a87fd8c6471))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.5.0
    - @wringer/http bumped to 0.1.14
  - peerDependencies
    - @wringer/core bumped to 0.5.0

## [0.4.4](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.4.3...@wringer/gunshi@0.4.4) (2026-12-03)

### Bug Fixes

- **gunshi:** end the verify run before the push in the verify skill
  ([#327](https://github.com/zgeoff/wringer/issues/327))
  ([b90a8db](https://github.com/zgeoff/wringer/commit/b90a8dba9887a7b9144230f3fc0e100317faa746))

## [0.4.3](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.4.2...@wringer/gunshi@0.4.3) (2026-12-02)

### Features

- add check flags and judge for journey scripts
  ([#320](https://github.com/zgeoff/wringer/issues/320))
  ([6d3df84](https://github.com/zgeoff/wringer/commit/6d3df84522de0258562ee492c53a8cad6d7c3a27))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.5
    - @wringer/http bumped to 0.1.13
  - peerDependencies
    - @wringer/core bumped to 0.4.5

## [0.4.2](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.4.1...@wringer/gunshi@0.4.2) (2026-12-02)

### Bug Fixes

- **gate:** pass a stale verdict and show it in the report
  ([#322](https://github.com/zgeoff/wringer/issues/322))
  ([477bb92](https://github.com/zgeoff/wringer/commit/477bb9252b3e3087a9e184955696d9397b3d7396))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.4
    - @wringer/http bumped to 0.1.12
  - peerDependencies
    - @wringer/core bumped to 0.4.4

## [0.4.1](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.4.0...@wringer/gunshi@0.4.1) (2026-12-01)

### Features

- **browser:** install a missing browser build when up starts a run
  ([#313](https://github.com/zgeoff/wringer/issues/313))
  ([470fd87](https://github.com/zgeoff/wringer/commit/470fd87be70d5400cc574f4f6bd8e21c5b213e7b))
- **core:** let a launch target set how long up waits for it
  ([#312](https://github.com/zgeoff/wringer/issues/312))
  ([cf288ac](https://github.com/zgeoff/wringer/commit/cf288acc81e953663ef4707dbb36049ab8e69066))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.3
    - @wringer/http bumped to 0.1.11
  - peerDependencies
    - @wringer/core bumped to 0.4.3

## [0.4.0](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.12...@wringer/gunshi@0.4.0) (2026-12-01)

### ⚠ BREAKING CHANGES

- **browser:** a host must provide playwright-core 1.64.0 or newer. Add it beside @wringer/browser
  and install its headless shell build.

### Features

- **browser:** take playwright-core as a peer dependency
  ([#310](https://github.com/zgeoff/wringer/issues/310))
  ([ae268c6](https://github.com/zgeoff/wringer/commit/ae268c60a592c15b1b9657ad7ea6ab0673c2ae3a))

## [0.3.12](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.11...@wringer/gunshi@0.3.12) (2026-11-28)

### Features

- **core:** flag a feature from the files its entries import
  ([#283](https://github.com/zgeoff/wringer/issues/283))
  ([7483c54](https://github.com/zgeoff/wringer/commit/7483c541b2b71904894d17721c5ad34a1cb3d292))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.2
    - @wringer/http bumped to 0.1.10
  - peerDependencies
    - @wringer/core bumped to 0.4.2

## [0.3.11](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.10...@wringer/gunshi@0.3.11) (2026-11-26)

### Features

- **gunshi:** add a --brief flag that prints one short line
  ([#275](https://github.com/zgeoff/wringer/issues/275))
  ([0912a86](https://github.com/zgeoff/wringer/commit/0912a86867f238e8c8806fa24e400ce45fae048a))

## [0.3.10](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.9...@wringer/gunshi@0.3.10) (2026-11-21)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/http bumped to 0.1.9

## [0.3.9](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.8...@wringer/gunshi@0.3.9) (2026-11-21)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.1
    - @wringer/http bumped to 0.1.8
  - peerDependencies
    - @wringer/core bumped to 0.4.1

## [0.3.8](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.7...@wringer/gunshi@0.3.8) (2026-11-21)

### Features

- **gunshi:** read declared secrets from a source once at up
  ([#237](https://github.com/zgeoff/wringer/issues/237))
  ([c152bbe](https://github.com/zgeoff/wringer/commit/c152bbecb0b299a8c5833b5d30e58d1fc9c18480))

### Bug Fixes

- remove the causes of the verify guide's mistake lists
  ([#224](https://github.com/zgeoff/wringer/issues/224))
  ([272c96e](https://github.com/zgeoff/wringer/commit/272c96ec0533cd90867dcdd4510f384f1f2e7bc4))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.0
    - @wringer/http bumped to 0.1.7
  - peerDependencies
    - @wringer/core bumped to 0.4.0

## [0.3.7](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.6...@wringer/gunshi@0.3.7) (2026-11-20)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.3.3
    - @wringer/http bumped to 0.1.6
  - peerDependencies
    - @wringer/core bumped to 0.3.3

## [0.3.6](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.5...@wringer/gunshi@0.3.6) (2026-11-20)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.3.2
    - @wringer/http bumped to 0.1.5
  - peerDependencies
    - @wringer/core bumped to 0.3.2

## [0.3.5](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.4...@wringer/gunshi@0.3.5) (2026-11-16)

### Bug Fixes

- **gunshi:** move verify template detail into references
  ([#177](https://github.com/zgeoff/wringer/issues/177))
  ([746e0cd](https://github.com/zgeoff/wringer/commit/746e0cd96131dd9f15f50d5a97f448171d707185))

## [0.3.4](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.3...@wringer/gunshi@0.3.4) (2026-11-16)

### Bug Fixes

- **gunshi:** clarify the verify template's terms and step order
  ([cee25ac](https://github.com/zgeoff/wringer/commit/cee25acb1ab8f90416b376bae3f038ea71fea531))

## [0.3.3](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.2...@wringer/gunshi@0.3.3) (2026-11-15)

### Bug Fixes

- **gunshi:** define the verify skill's terms and its no-pr case
  ([#162](https://github.com/zgeoff/wringer/issues/162))
  ([b196d35](https://github.com/zgeoff/wringer/commit/b196d350cfb901a33e7990f7abb991aec24e2e61))

## [0.3.2](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.1...@wringer/gunshi@0.3.2) (2026-11-14)

### Features

- **core:** let a doctor check skip the targets outside its list
  ([#159](https://github.com/zgeoff/wringer/issues/159))
  ([bffdd95](https://github.com/zgeoff/wringer/commit/bffdd957a82bcd3c9ef41ed9a93a277a1de5bebc))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.3.1
    - @wringer/http bumped to 0.1.4
  - peerDependencies
    - @wringer/core bumped to 0.3.1

## [0.3.1](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.3.0...@wringer/gunshi@0.3.1) (2026-11-14)

### Features

- **mcp:** add the mcp driver ([#149](https://github.com/zgeoff/wringer/issues/149))
  ([e418422](https://github.com/zgeoff/wringer/commit/e4184224493371581c33e1fea55a08ddf058f0de))

## [0.3.0](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.2.0...@wringer/gunshi@0.3.0) (2026-11-14)

### ⚠ BREAKING CHANGES

- **core:** scrub every known secret at the sinks
- **gunshi:** serve the guide from the cli and drop skill install

### Features

- **core:** add a rest port for pull request descriptions
  ([ef0ed06](https://github.com/zgeoff/wringer/commit/ef0ed067dfe4bbfb1f71973d2b36dd4323deb3e4)),
  closes [#111](https://github.com/zgeoff/wringer/issues/111)
- **core:** fail lint when no glob covers the registry file
  ([1aab324](https://github.com/zgeoff/wringer/commit/1aab32402d978c71d0d66a264b65bb726365e52b)),
  closes [#107](https://github.com/zgeoff/wringer/issues/107)
- **core:** scope each verdict to its own feature's files
  ([597a5f4](https://github.com/zgeoff/wringer/commit/597a5f41259b6e80cca83ee6fdfd7a97236e00cf)),
  closes [#104](https://github.com/zgeoff/wringer/issues/104)
- **core:** scrub every known secret at the sinks
  ([6c14eb0](https://github.com/zgeoff/wringer/commit/6c14eb05cfb599a4e156d8df04259ba1c19e206b)),
  closes [#108](https://github.com/zgeoff/wringer/issues/108)
- **core:** upload evidence through a generic file-host uploader
  ([cdf222e](https://github.com/zgeoff/wringer/commit/cdf222eb19a822ddf1ad415b0496e192e8e893db)),
  closes [#112](https://github.com/zgeoff/wringer/issues/112)
- **gunshi:** lint the skill shape, the feature table and every glob
  ([3dd1bbf](https://github.com/zgeoff/wringer/commit/3dd1bbf8407142cf25d74fe048cc31b4de3f9732)),
  closes [#121](https://github.com/zgeoff/wringer/issues/121)
- **gunshi:** replace the template version with a content hash
  ([6be8dad](https://github.com/zgeoff/wringer/commit/6be8dadcafa074db88f6583f7de6f8fb5738e497)),
  closes [#123](https://github.com/zgeoff/wringer/issues/123)
- **gunshi:** serve the guide from the cli and drop skill install
  ([28bce50](https://github.com/zgeoff/wringer/commit/28bce50f887cbc5129b72b1abbf870e6c52d124c)),
  closes [#122](https://github.com/zgeoff/wringer/issues/122)
- **scripts:** add a check that a pr carries a passing wringer report
  ([df0a7ce](https://github.com/zgeoff/wringer/commit/df0a7ce3701454d4c502c0b2a34079287477ba2c)),
  closes [#117](https://github.com/zgeoff/wringer/issues/117)
- take zod as a peer dependency in the published packages
  ([5d62c6d](https://github.com/zgeoff/wringer/commit/5d62c6def83a06c8be284967928dc3286099e92b)),
  closes [#130](https://github.com/zgeoff/wringer/issues/130)
- **terminal:** add the terminal driver ([#147](https://github.com/zgeoff/wringer/issues/147))
  ([c6c98c1](https://github.com/zgeoff/wringer/commit/c6c98c1f35d90261527124a89c43f4abea9d898e))

### Bug Fixes

- **gunshi:** restore the cli guide that a bad squash reverted
  ([4ad5051](https://github.com/zgeoff/wringer/commit/4ad5051f4e4bc1ec7ef848c7a0de2c433b6f4966))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.3.0
    - @wringer/http bumped to 0.1.3
  - peerDependencies
    - @wringer/core bumped to 0.3.0

## [0.2.0](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.1.1...@wringer/gunshi@0.2.0) (2026-11-12)

### ⚠ BREAKING CHANGES

- **core:** ignore no-effect paths and fail the gate on unmapped ones
  ([#99](https://github.com/zgeoff/wringer/issues/99))

### Features

- **core:** ignore no-effect paths and fail the gate on unmapped ones
  ([#99](https://github.com/zgeoff/wringer/issues/99))
  ([c781102](https://github.com/zgeoff/wringer/commit/c7811021a3b6eaaebd8e7dbcf65639315d85acf6))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.2.0
    - @wringer/http bumped to 0.1.2
  - peerDependencies
    - @wringer/core bumped to 0.2.0

## [0.1.1](https://github.com/zgeoff/wringer/compare/@wringer/gunshi@0.1.0...@wringer/gunshi@0.1.1) (2026-11-08)

### Features

- **gunshi:** add the build skill, its template and a lint command
  ([#80](https://github.com/zgeoff/wringer/issues/80))
  ([fa40f43](https://github.com/zgeoff/wringer/commit/fa40f434238b5548beedc2d1665665349588587c))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.1.2
    - @wringer/http bumped to 0.1.1
  - peerDependencies
    - @wringer/core bumped to 0.1.2

## 0.1.0 (2026-11-07)

### Features

- **gunshi:** add the verify cli adapter ([#35](https://github.com/zgeoff/wringer/issues/35))
  ([ecd78dd](https://github.com/zgeoff/wringer/commit/ecd78ddaeeb2ddc5a033ea5b54038027b8779a7e))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.1.1
  - peerDependencies
    - @wringer/core bumped to 0.1.1
