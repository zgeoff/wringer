import { createHostUploader } from '@wringer/core';
import type { Wringer } from '@wringer/core';
import { buildShopBase } from './build-shop-base.ts';
import type { ShopRegistryOptions } from './build-shop-base.ts';

// wringer's own verify registry: the shop base, driven through each package's real CLI, with one
// feature for each package. Its `local` target uploads evidence to the host in `CLOUD_FILES_URL`,
// with `CLOUD_FILES_TOKEN`.
export function createWringerRegistry(options: ShopRegistryOptions = {}): Wringer {
  return buildShopBase('wringer', { ...options, evidence: 'upload' })
    .hook(
      'upload',
      createHostUploader({ urlEnv: 'CLOUD_FILES_URL', tokenEnv: 'CLOUD_FILES_TOKEN' }),
    )
    .feature(
      {
        name: 'browser-driver',
        summary: 'Drive the shop page in a real browser',
      },
      {
        name: 'http-driver',
        summary: 'Send HTTP requests to the app and read the answers',
      },
      {
        name: 'db-driver',
        summary: 'Query the app database and read the rows',
      },
      {
        name: 'stream-driver',
        summary: "Read the app's log lines",
      },
      {
        name: 'terminal-driver',
        summary: "Drive the shop's terminal screen in a pseudo-terminal",
      },
      {
        name: 'mcp-driver',
        summary: "Call the shop's MCP tools to list and place orders",
      },
      {
        name: 'core',
        summary: 'Run the app, keep each run and its evidence, and report each verdict',
      },
      {
        name: 'cli',
        summary: 'Parse the command line and print each envelope',
      },
      {
        name: 'guide',
        summary: 'Print the guide for adding a verify CLI, or one of its topics',
      },
    )
    .build();
}
