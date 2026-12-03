export interface PullRequestView {
  readonly number: number;
  readonly url: string;
  readonly body: string;
  readonly baseBranch: string;
  readonly state: 'open' | 'closed' | 'merged';
}

export type PullRequestFound =
  | { readonly kind: 'one'; readonly pr: PullRequestView }
  | { readonly kind: 'none' }
  | { readonly kind: 'many'; readonly numbers: readonly number[] };

// A PR host's pull requests, as a command reads and writes their descriptions. A failure throws a
// WringerError with code `environment`, whose message never carries the host's token.
export interface PullRequestHost {
  // `branch` is the current branch. `number` comes from `--pr`, and finds that PR in any state.
  readonly findOpen: (
    request: { readonly branch: string } | { readonly number: number },
  ) => Promise<PullRequestFound>;
  readonly readBody: (number: number) => Promise<PullRequestView>;
  readonly writeBody: (number: number, body: string) => Promise<void>;
}
