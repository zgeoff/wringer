# HTTP driver

Follow the registration steps in the [package README](../../packages/http/README.md) and run
`http request --help` to look up command options. Choose where requests go in the target's endpoint
map. Add a custom transport when the repo needs to supply a session. A failed request can still
change app state.

## Target config

You can request any HTTP or HTTPS endpoint in the target's endpoint map. Add a named entry to the
driver's `endpoints` config only to change how `doctor` probes that endpoint. Use `baseURL` to
override the default endpoint's address.

A grant without an endpoint applies to the default endpoint. If the same operation runs on a named
endpoint, grant it there by name. The driver matches the method and URL pathname, so a grant cannot
distinguish requests by query parameter. See [Target access](../architecture/target-access.md) for
how wringer checks grants.

## Transport

Use the built-in transport for requests that need no repo-managed session. In a custom transport,
choose the session by `route.endpoint` and add it only when `route.auth` is true. If you set
`healthAuth: false` on any endpoint config, declare the route parameter in your custom transport,
even for authenticated requests on that target.

Forward `redirect: 'manual'` because following a redirect can send the same method and body to a
path wringer did not check. Forward the abort signal so the transport can stop when the request
budget runs out.

## Redaction

Choose `redact.bodyPaths` for secrets at known paths in JSON. In an action, you receive the original
response. In the CLI and evidence, you get a redacted copy. If the app or transport can echo a
credential you add in the transport, register it as a declared secret. The driver's copy of the
request excludes that credential. See [Secret handling](../architecture/secret-handling.md) for how
wringer collects and scrubs values.

## After a request fails

The app can apply a change before the response body stalls or the evidence write fails. A timeout
can also leave the app processing the request. Retrying can repeat the change.

1. Check the app's state with a separate read.
2. Retry only if the first attempt ended without applying the change or if repeating it is safe.
