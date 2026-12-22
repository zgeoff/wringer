# HTTP driver

Follow the registration steps in the [package README](../../packages/http/README.md) and run
`http request --help` to look up command options. Omit `--endpoint` to use the default endpoint. Add
a custom transport when the repo needs to supply a session. A failed request can still change app
state.

## Target config

Choose an HTTP or HTTPS endpoint from the target's endpoint map. Configure a named endpoint in the
driver to change how `doctor` probes it.

A grant without an endpoint applies to the default endpoint. If you run the same operation on a
named endpoint, include that endpoint in the grant. The driver matches the method and URL pathname,
so a grant cannot distinguish requests by query parameter. See
[Target access](../architecture/target-access.md) for how wringer checks grants.

## Transport

Use the built-in transport for requests that need no repo-managed session. In a custom transport,
use `route.endpoint` to choose the session. Add the session only when `route.auth` is true. If you
set `healthAuth: false` for any endpoint, declare the route parameter in your custom transport even
for authenticated requests on that target.

The built-in transport refuses a compressed response that was cut short or damaged, or that has
extra bytes after its end. Wringer can't check this for a custom transport, because the `Response`
you return no longer holds the bytes the server sent. On Bun 1.5, `fetch` returns the first part of
a cut-short body with no error. To refuse one in a custom transport, call `fetch` with
`decompress: false` and decode the body yourself.

Forward `redirect: 'manual'` because following a redirect can send the same method and body to a
path wringer did not check. Forward the abort signal so the transport can stop when the request
budget runs out.

## Redaction

Wringer masks a bare token in a URL path, such as `/reset/<token>`, only when its value is a known
secret of the run. It does not catch any other bare token in a path.

Wringer masks a JSON or form field that is named for a secret, such as `access_token`, `password` or
`sessionID`. If a secret's field has any other name, add its JSON path to `redact.bodyPaths`. In an
action, you receive the original response, so read a masked value there when a later request needs
it. In the CLI and evidence, you get a redacted copy. If you add a credential in the transport,
register the credential as a declared secret when the app or transport can echo it. The driver's
copy of the request excludes that credential. See
[Secret handling](../architecture/secret-handling.md) for how wringer collects and scrubs values.

## After a request fails

The app can apply a change before the response body stalls or the evidence write fails. The app can
keep processing the request after a timeout. Retrying can repeat the change.

1. Check the app's state with a separate read.
2. Retry only if the first attempt ended without applying the change or if repeating it is safe.
