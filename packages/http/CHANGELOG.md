# Changelog

## [0.2.6](https://github.com/zgeoff/wringer/compare/@wringer/http@0.2.5...@wringer/http@0.2.6) (2026-12-23)


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @wringer/core bumped to 0.8.5
  * peerDependencies
    * @wringer/core bumped to 0.8.5

## [0.2.5](https://github.com/zgeoff/wringer/compare/@wringer/http@0.2.4...@wringer/http@0.2.5) (2026-12-23)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.8.4
  - peerDependencies
    - @wringer/core bumped to 0.8.4

## [0.2.4](https://github.com/zgeoff/wringer/compare/@wringer/http@0.2.3...@wringer/http@0.2.4) (2026-12-22)

### Bug Fixes

- close leaks and over-masking in the secret scrubber
  ([#428](https://github.com/zgeoff/wringer/issues/428))
  ([124d117](https://github.com/zgeoff/wringer/commit/124d117685aa387859fa4bf67268e20a7cae3552))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.8.3
  - peerDependencies
    - @wringer/core bumped to 0.8.3

## [0.2.3](https://github.com/zgeoff/wringer/compare/@wringer/http@0.2.2...@wringer/http@0.2.3) (2026-12-22)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.8.2
  - peerDependencies
    - @wringer/core bumped to 0.8.2

## [0.2.2](https://github.com/zgeoff/wringer/compare/@wringer/http@0.2.1...@wringer/http@0.2.2) (2026-12-22)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.8.1
  - peerDependencies
    - @wringer/core bumped to 0.8.1

## [0.2.1](https://github.com/zgeoff/wringer/compare/@wringer/http@0.2.0...@wringer/http@0.2.1) (2026-12-22)

### Bug Fixes

- **http:** refuse a compressed response that was cut short
  ([#420](https://github.com/zgeoff/wringer/issues/420))
  ([9d2e681](https://github.com/zgeoff/wringer/commit/9d2e68132194e6720030100c727c32e2c0f39c7f))

## [0.2.0](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.20...@wringer/http@0.2.0) (2026-12-15)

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
  - peerDependencies
    - @wringer/core bumped to 0.8.0

## [0.1.20](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.19...@wringer/http@0.1.20) (2026-12-11)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.7.4
  - peerDependencies
    - @wringer/core bumped to 0.7.4

## [0.1.19](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.18...@wringer/http@0.1.19) (2026-12-09)

### Features

- slim the verify skill to its check loop ([#373](https://github.com/zgeoff/wringer/issues/373))
  ([a6a3057](https://github.com/zgeoff/wringer/commit/a6a30573661b87e950d4c6a37df7013fd0ba907c))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.7.3
  - peerDependencies
    - @wringer/core bumped to 0.7.3

## [0.1.18](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.17...@wringer/http@0.1.18) (2026-12-09)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.7.2
  - peerDependencies
    - @wringer/core bumped to 0.7.2

## [0.1.17](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.16...@wringer/http@0.1.17) (2026-12-07)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.7.1
  - peerDependencies
    - @wringer/core bumped to 0.7.1

## [0.1.16](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.15...@wringer/http@0.1.16) (2026-12-07)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.7.0
  - peerDependencies
    - @wringer/core bumped to 0.7.0

## [0.1.15](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.14...@wringer/http@0.1.15) (2026-12-07)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.6.0
  - peerDependencies
    - @wringer/core bumped to 0.6.0

## [0.1.14](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.13...@wringer/http@0.1.14) (2026-12-03)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.5.0
  - peerDependencies
    - @wringer/core bumped to 0.5.0

## [0.1.13](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.12...@wringer/http@0.1.13) (2026-12-02)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.5
  - peerDependencies
    - @wringer/core bumped to 0.4.5

## [0.1.12](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.11...@wringer/http@0.1.12) (2026-12-02)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.4
  - peerDependencies
    - @wringer/core bumped to 0.4.4

## [0.1.11](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.10...@wringer/http@0.1.11) (2026-12-01)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.3
  - peerDependencies
    - @wringer/core bumped to 0.4.3

## [0.1.10](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.9...@wringer/http@0.1.10) (2026-11-28)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.2
  - peerDependencies
    - @wringer/core bumped to 0.4.2

## [0.1.9](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.8...@wringer/http@0.1.9) (2026-11-21)

### Bug Fixes

- **http:** skip an endpoint whose address is not an http url
  ([#244](https://github.com/zgeoff/wringer/issues/244))
  ([3d1f73a](https://github.com/zgeoff/wringer/commit/3d1f73a19fecc5e2dc01b9df5a3f20d11c282b97))

## [0.1.8](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.7...@wringer/http@0.1.8) (2026-11-21)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.1
  - peerDependencies
    - @wringer/core bumped to 0.4.1

## [0.1.7](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.6...@wringer/http@0.1.7) (2026-11-21)

### Features

- **http:** add named endpoints and requests without the session
  ([#239](https://github.com/zgeoff/wringer/issues/239))
  ([b4ca76b](https://github.com/zgeoff/wringer/commit/b4ca76b00891ac24a1c7b7b9f3ae694d422a3152))

### Bug Fixes

- **http:** redact the cf-access-jwt-assertion header
  ([#232](https://github.com/zgeoff/wringer/issues/232))
  ([60f35ae](https://github.com/zgeoff/wringer/commit/60f35ae351b5dc956493974b15b2578c7750ca5e))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.4.0
  - peerDependencies
    - @wringer/core bumped to 0.4.0

## [0.1.6](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.5...@wringer/http@0.1.6) (2026-11-20)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.3.3
  - peerDependencies
    - @wringer/core bumped to 0.3.3

## [0.1.5](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.4...@wringer/http@0.1.5) (2026-11-20)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.3.2
  - peerDependencies
    - @wringer/core bumped to 0.3.2

## [0.1.4](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.3...@wringer/http@0.1.4) (2026-11-14)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.3.1
  - peerDependencies
    - @wringer/core bumped to 0.3.1

## [0.1.3](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.2...@wringer/http@0.1.3) (2026-11-14)

### Features

- **http:** redact http exchanges by structure
  ([93fe152](https://github.com/zgeoff/wringer/commit/93fe1525c15314259ec26f2239373a59ca388818)),
  closes [#109](https://github.com/zgeoff/wringer/issues/109)
- take zod as a peer dependency in the published packages
  ([5d62c6d](https://github.com/zgeoff/wringer/commit/5d62c6def83a06c8be284967928dc3286099e92b)),
  closes [#130](https://github.com/zgeoff/wringer/issues/130)

### Bug Fixes

- **core:** fail up and attach when the supervisor exits before ready
  ([e7c602f](https://github.com/zgeoff/wringer/commit/e7c602f83c5d61af1fc060b1711ab522ac73bc34)),
  closes [#128](https://github.com/zgeoff/wringer/issues/128)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.3.0
  - peerDependencies
    - @wringer/core bumped to 0.3.0

## [0.1.2](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.1...@wringer/http@0.1.2) (2026-11-12)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.2.0
  - peerDependencies
    - @wringer/core bumped to 0.2.0

## [0.1.1](https://github.com/zgeoff/wringer/compare/@wringer/http@0.1.0...@wringer/http@0.1.1) (2026-11-08)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.1.2
  - peerDependencies
    - @wringer/core bumped to 0.1.2

## 0.1.0 (2026-11-07)

### Features

- **http,db:** add the http and db drivers ([#37](https://github.com/zgeoff/wringer/issues/37))
  ([08c18ae](https://github.com/zgeoff/wringer/commit/08c18ae620f8f0a88a85aa79e75df0262354503b))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @wringer/core bumped to 0.1.1
  - peerDependencies
    - @wringer/core bumped to 0.1.1
