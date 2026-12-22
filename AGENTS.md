# AGENTS.md

Guidance for AI agents working in Switchyard. The guide for people is
[CONTRIBUTING.md](CONTRIBUTING.md); read [How it is built](docs/architecture.md)
before changing how the Worker talks to GitHub.

## Commands

```sh
npm install      # dependencies, from the committed lockfile
npm run check    # cf workers types, then tsc --noEmit
npm test         # vitest
npm run build    # cf build
npm run dev      # cf dev
```

Run `npm run check` and `npm test` before every push.

## Rules that do not bend

- **This repository is public and generic.** Never write the name of a real
  organization, domain, person or project into code, tests, docs, commits or
  pull requests. Examples use `example`, `your-org` and `octocat`.
  Deployment values come from the build's environment through
  `cloudflare.config.ts`.
- **No secrets in the repository,** including ones often called harmless,
  such as a Sentry DSN. Secrets are set on the Worker. A new one is added to
  `AppEnv` in `src/env.ts`, to `.dev.vars.example` with an empty value, and to
  `docs/setup.md`.
- **GitHub is the only data store.** Do not add a database, key-value
  namespace or cache of GitHub's data. A person's own view settings live in
  their browser.
- **Writes are made as the signed-in person** where sign-in is set up, never
  as the app.
- **Nothing reaches Sentry or PostHog that carries a token:** no request or
  response bodies, cookies or query strings.

## Working with GitHub's API

- Every request goes through the `GitHub` client in `src/github/app.ts`.
- Projects are read and written through GraphQL. Do not move project items to
  REST: it lists nothing to an app installation here.
- A value from an address or a form is checked against a strict pattern
  before it goes into a GraphQL variable or a search query. See
  `ORGANIZATION` and `NODE_ID` in `src/index.ts`.
- Check a new or changed GraphQL query against GitHub's published schema
  before pushing: a field that does not exist fails the whole query, and the
  tests' stand-in for GitHub will not notice.
- A page's read passes `partial` so that one withheld field does not blank
  the page.

## Pages

- One file per page in `src/views/`, built on `layout()` from `layout.ts`.
- Every value from GitHub is rendered through Hono's `html` tag, which
  escapes it. `raw()` is for this repository's own CSS and script only.
- A request that changes something is a `POST` and is refused unless its
  `Origin` is this site.
- Colors come from the CSS variables in `layout.ts`. Pages work in light and
  dark.

## Tests

Tests call `app.request()` with a fake `fetch` (`fakeGitHub` in
`test/board.test.ts`). Test what a person would see or what GitHub is sent.
Do not pin a static mapping, such as which constant names which color.

## Commits and pull requests

Conventional Commit titles. A pull request says what changed and why; it does
not list test counts or who approved it. When a change relies on the shape of
an external API, link that API's documentation in the body. A commit or pull
request written by an AI agent carries a co-author trailer naming it.

## Documentation

Keep the README short. A new setting, page or rule updates the matching page
in `docs/`.
