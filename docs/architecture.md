# How it is built

Switchyard is one Cloudflare Worker: a [Hono](https://hono.dev) app that
renders HTML on the server, with a little plain script in the page. It is
built and deployed with the `cf` CLI and Vite.

## GitHub is the only store

The Worker has no database, key-value store or cache of GitHub's data. A page
is read from GitHub when it is asked for, and a change is written to GitHub
before the page says it was made. What a person chooses about their own view,
such as which fields a board shows, stays in their browser.

Before adding storage, look for where GitHub already keeps the fact: an issue
field, a project field, a label, a comment.

## Who a request acts as

- **A signed-in person.** Their GitHub App user token, kept in the session
  cookie and renewed with its refresh token. All reads and writes use it.
- **The app.** Without sign-in set up, an installation token for the one
  configured organization.

`src/github/app.ts` holds both in one `GitHub` client. Nothing else builds an
`Authorization` header.

## Reading GitHub

Projects go through GraphQL (`src/github/projects.ts`): the REST items
endpoint lists nothing to an app installation for a project whose items
GraphQL returns in full. Lists of issues and pull requests use GraphQL search
(`src/github/work.ts`).

A read tolerates a partial answer. When GitHub withholds a part the caller
may not see, that part is left empty and the rest is shown.

## Layout of the code

| Path | Holds |
| --- | --- |
| `src/index.ts` | The routes, and the sign-in wall in front of them. |
| `src/session.ts` | The encrypted session cookie. |
| `src/github/` | Everything that talks to GitHub. |
| `src/views/` | One file per page, on the shared `layout.ts`. |
| `src/telemetry.ts`, `src/instrument.server.ts` | PostHog and Sentry. |
| `cloudflare.config.ts` | The Worker's bindings and deployment settings. |
| `test/` | Tests that drive the app against a stand-in for GitHub. |
