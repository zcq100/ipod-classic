# Security Policy

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report them privately through the repository's
[GitHub Security Advisories](https://github.com/zcq100/ipod-classic/security/advisories/new)
with steps to reproduce and any relevant environment details. You can expect an
initial response within a few days.

## Deployment notes

- **Never commit credentials.** `.env.local`, `.env.*.local` and `.dev.vars`
  are ignored by git and must not be committed. Use dedicated, least-privilege
  Subsonic accounts.
- **`direct` mode exposes credentials to visitors.** In `direct` builds the
  browser receives the Subsonic server, username, salt and token, and anyone
  who can load the site can reuse them against the server.
- **Worker `proxy` mode requires a trusted auth boundary.** By default the
  Worker rejects `/api/music/` requests without the request header configured
  by `PROXY_AUTH_HEADER` (default `oai-authenticated-user-id`). Your front
  gateway must strip any client-supplied copy of that header and only inject it
  after successful authentication. If you set `PROXY_AUTH_REQUIRED=false`, the
  proxy is open to anyone who can reach the Worker.
- **Auth parameters appear in Subsonic query strings.** Avoid logging or
  sharing complete request URLs in production.
