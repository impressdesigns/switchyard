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

Each layer has one job, and a request passes through them in this order.

| Path                                                             | Job                                                                                                                                     |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                                                   | Puts the middleware and the route files together.                                                                                       |
| `src/middleware/`                                                | What runs before every route: the session and the sign-in wall.                                                                         |
| `src/routes/`                                                    | One file per section of the site. A route checks what came in, asks `github/` for a model, and hands it to a page. It builds no markup. |
| `src/github/`                                                    | The only code that talks to GitHub. It returns plain typed models, never GitHub's own shapes.                                           |
| `src/pages/`                                                     | One file per page. A page arranges components.                                                                                          |
| `src/components/`                                                | The shared pieces, each a typed function with its stylesheet beside it.                                                                 |
| `src/styles/`                                                    | The tokens (every color, and the shared sizes), the base rules, and the list that joins all stylesheets into one.                       |
| `src/client/`                                                    | Script that runs in the browser, as type-checked JavaScript.                                                                            |
| `src/app.ts`                                                     | What routes share: the context types and how a request reaches GitHub.                                                                  |
| `src/session.ts`, `src/telemetry.ts`, `src/instrument.server.ts` | The session cookie, PostHog and Sentry.                                                                                                 |
| `cloudflare.config.ts`                                           | The Worker's bindings and deployment settings.                                                                                          |
| `test/`                                                          | One test file per route file, with the stand-in for GitHub in `support.ts`.                                                             |

Pages are rendered on the Worker with Hono's JSX; nothing is rendered in the
browser. The stylesheet and a page's scripts are sent inside the page, so
there are no asset requests.

`/components` draws every shared component with made-up data.
