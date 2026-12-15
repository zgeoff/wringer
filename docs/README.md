# Documentation

## Architecture

- [The path from CLI invocation to result, and what wringer stores](./architecture/overview.md)
- [How wringer starts, stops and recovers a run](./architecture/run-ownership.md)
- [Where wringer checks what a target allows](./architecture/target-access.md)
- [Deadlines, cancellation and late failures](./architecture/deadlines-and-cancellation.md)
- [How wringer logs commands and ties them to a verdict](./architecture/verification-records.md)
- [How wringer shares secrets, scrubs output and protects values that must stay intact](./architecture/secret-handling.md)
- [How wringer fits a report into a pull request and checks evidence before upload](./architecture/publishing.md)

## Decisions

- [0001. Fingerprint each feature separately](./decisions/0001-fingerprint-each-feature-separately.md) (superseded by 0004).
- [0002. A journey is a bash script](./decisions/0002-a-journey-is-a-bash-script.md) (superseded by 0004).
- [0003. The gate passes a stale verdict](./decisions/0003-the-gate-passes-a-stale-verdict.md) (superseded by 0004).
- [0004. Why wringer leaves verdicts to the agent](./decisions/0004-wringer-helps-agents-check-their-own-work.md)

## Runbooks and reference

- [Set up, publish and recover releases](./runbooks/releasing.md)
- [Select data from command output, check values and wait for expected results](./reference/check-flags.md)
- [How the verify CLI parses requests, checks maps and prints results](./reference/verify-cli.md)
- [Browser commands and limits](./reference/browser-driver.md)
- [Database commands and limits](./reference/db-driver.md)
- [HTTP commands and limits](./reference/http-driver.md)
- [MCP commands and limits](./reference/mcp-driver.md)
- [Stream commands and limits](./reference/stream-driver.md)
- [Terminal commands and limits](./reference/terminal-driver.md)
- [The core package](./reference/core.md)
- [Errors and their exit codes](./reference/error-codes.md)
- [Terms](./reference/terms.md)
- [Select an element for a browser command](./reference/browser-locators.md)
- [Where the wrapper reads declared secrets](./reference/declared-secret-source.md)
- [Named HTTP endpoints and requests outside the session](./reference/http-endpoints.md)
