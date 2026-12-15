<div align="center">
  <h1>@wringer/mcp</h1>

  <p>
    <a href="https://www.npmjs.com/package/@wringer/mcp"><img src="https://img.shields.io/npm/v/@wringer/mcp" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
</div>

**mcp** lets your agent call the tools of your app's MCP servers, over stdio or Streamable HTTP, and
keeps each result as evidence.

## Install

```bash
bun add @wringer/core @wringer/mcp # Requires Bun 1.4 or later
```

## Usage

```ts
import { createWringer, local } from '@wringer/core';
import { mcp } from '@wringer/mcp';

export const registry = createWringer({ name: 'shop' })
  .use(mcp({}))
  .target('local', {
    mode: 'attach',
    access: 'read-only',
    host: local(),
    endpoints: () => ({ mcp: 'https://mcp.shop.example' }),
    drivers: {
      mcp: (ctx) => ({
        servers: {
          atc: {
            transport: 'http',
            url: `${ctx.endpoints['mcp']}/mcp`,
            auth: {
              clientCredentials: {
                issuer: 'https://mcp.shop.example',
                clientID: 'service:wringer-ro',
                secretEnv: 'ATC_MCP_SECRET',
                scope: 'read',
              },
            },
            readTools: ['atc_sessions_list', 'atc_session_get'],
          },
          local: { transport: 'stdio', command: ['bun', 'src/mcp.ts'], readTools: [] },
        },
      }),
    },
  })
  .build();
```

Once `attach` (or `up` on a launch target) starts a run and `doctor` passes, call a tool from the
CLI:

```bash
bun verify mcp tools --server atc
bun verify mcp call atc_sessions_list --server atc
```

## Features

- **Servers by name:** the target names each server, so an agent never passes a URL or a command
  line.
- **[Sign-in](../../docs/reference/mcp-driver.md#commands):** OAuth client credentials or a bearer
  token, read from the supervisor's environment.
- **[Read-only targets](../../docs/reference/mcp-driver.md#read-only-targets):** a read-only target
  calls only the tools in `readTools`.
- **[No leaked secrets](../../docs/reference/mcp-driver.md#secrets):** known secrets and tokens are
  redacted from the envelope and the evidence.

## Documentation

Read [the MCP driver](../../docs/reference/mcp-driver.md) for each server key and command.
