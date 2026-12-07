import { createHostUploader } from '@wringer/core';
import type { Wringer } from '@wringer/core';
import { buildShopBase } from './build-shop-base.ts';
import type { ShopRegistryOptions } from './build-shop-base.ts';

// wringer's own verify registry: the shop base, driven through each package's real CLI, with a
// feature for each driver package and for each part of the core and the CLI. Its `local` target
// uploads evidence to the host in `CLOUD_FILES_URL`, with `CLOUD_FILES_TOKEN`.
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
        area: 'Drivers',
      },
      {
        name: 'http-driver',
        summary: 'Send HTTP requests to the app and read the answers',
        area: 'Drivers',
      },
      {
        name: 'db-driver',
        summary: 'Query the app database and read the rows',
        area: 'Drivers',
      },
      {
        name: 'stream-driver',
        summary: "Read the app's log lines",
        area: 'Drivers',
      },
      {
        name: 'terminal-driver',
        summary: "Drive the shop's terminal screen in a pseudo-terminal",
        area: 'Drivers',
      },
      {
        name: 'mcp-driver',
        summary: "Call the shop's MCP tools to list and place orders",
        area: 'Drivers',
      },
      {
        name: 'runs',
        summary:
          'Start and stop the app, keep each run, and warn when a run is not fit to check on',
        area: 'Runs and verdicts',
      },
      {
        name: 'verdicts',
        summary: "Record an agent's verdict, and report the verdicts in the pull request",
        area: 'Runs and verdicts',
      },
      {
        name: 'cli',
        summary: 'Parse the command line and print each envelope',
        area: 'Command line',
      },
      {
        name: 'lint',
        summary: 'Check the registry and the verify skill against each other',
        area: 'Skill and guide',
      },
      {
        name: 'guide',
        summary: 'Print the guide for adding a verify CLI, or one of its topics',
        area: 'Skill and guide',
      },
    )
    .build();
}
