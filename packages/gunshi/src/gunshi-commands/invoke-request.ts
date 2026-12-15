import type { GunshiFlags } from '@zgeoff/gunshi-schema';

export interface InvokeRequest {
  readonly cliName: string;
  readonly path: readonly string[];

  // The command's own flags with the global flags beside them.
  readonly flags: GunshiFlags;
}
