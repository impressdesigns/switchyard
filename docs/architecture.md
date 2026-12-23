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

The signed-in person, always: their GitHub App user token, kept in the
session cookie and renewed with its refresh token. The Worker has no token of
its own. `src/github/app.ts` holds the one `GitHub` client, built on
[Octokit](https://github.com/octokit); nothing else builds an `Authorization`
header. The sign-in exchange and renewal are Octokit's too.

## Reading GitHub

Almost everything goes through GraphQL: one query reads a page, and the
file that holds the query turns GitHub's answer into the model the page is
given. Projects must: the REST items endpoint lists nothing to an app
installation for a project whose items GraphQL returns in full. REST is kept
for what GraphQL does not have: labels and milestones, an issue's artifacts,
re-running checks and rendering Markdown.

Each query is checked against GitHub's schema, and the types of its
variables and its answer are generated from it, by `npm run generate`
([GraphQL Code Generator](https://the-guild.dev/graphql/codegen)) into
`src/github/generated`. The schema is the one Octokit publishes.

A read tolerates a partial answer. When GitHub withholds a part the caller
may not see, that part is left empty and the rest is shown.

## Layout of the code

Each layer has one job, and a request passes through them in this order.

| Path                                                             | Job                                                                                                                                                            |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                                                   | Puts the middleware and the route files together.                                                                                                              |
| `src/middleware/`                                                | What runs before every route: the session and the sign-in wall.                                                                                                |
| `src/routes/`                                                    | One file per section of the site. A route checks what came in, asks `github/` for a model, and hands it to a page. It builds no markup.                        |
| `src/github/`                                                    | The only code that talks to GitHub. It returns plain typed models, never GitHub's own shapes.                                                                  |
| `src/pages/`                                                     | One file per page. A page arranges components.                                                                                                                 |
| `src/components/`                                                | The shared pieces, each a typed function with its stylesheet beside it.                                                                                        |
| `src/styles/`                                                    | The tokens (every color, and the shared sizes), the base rules, and the list that joins all stylesheets into one.                                              |
| `src/client/`                                                    | Script that runs in the browser, as type-checked JavaScript.                                                                                                   |
| `src/app.ts`, `src/forms.ts`, `src/problems.tsx`                 | What routes share: the context types, how a request reaches GitHub, how a posted form is read and checked, and what is answered when something cannot be done. |
| `src/session.ts`, `src/telemetry.ts`, `src/instrument.server.ts` | The session cookie, PostHog and Sentry.                                                                                                                        |
| `cloudflare.config.ts`                                           | The Worker's bindings and deployment settings.                                                                                                                 |
| `test/`                                                          | One test file per route file, with the stand-in for GitHub in `support.ts`.                                                                                    |

Pages are rendered on the Worker with Hono's JSX; nothing is rendered in the
browser. The stylesheet and the scripts are served by the Worker under
`/assets/`, at addresses that carry a mark of their text (`src/assets.ts`),
so a browser fetches each once and keeps it until it changes.

`/components` draws every shared component with made-up data.

## Changing something

Every change is a `POST` from this site's own pages, read through `fields()`
in `src/forms.ts`, which checks each value against the pattern its kind
needs. A page's forms post to that page's own address with a `what` field
naming the change, and the answer is a redirect back to the page. The one
exception is a change made from a script, a dragged card or an edited table
cell, which posts JSON to `/items/<item>/field`.
