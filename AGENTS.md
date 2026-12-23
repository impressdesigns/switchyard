# AGENTS.md

Guidance for AI agents working in Switchyard. The guide for people is
[CONTRIBUTING.md](CONTRIBUTING.md); read [How it is built](docs/architecture.md)
before changing how the Worker talks to GitHub.

## Commands

```sh
npm install      # dependencies, from the committed lockfile
npm run lint     # Biome: formatting and lint
npm run format   # apply Biome's formatting and safe fixes
npm run check    # cf workers types, then tsc for the Worker and for src/client
npm test         # vitest
npm run build    # cf build
npm run dev      # cf dev
```

Run `npm run lint`, `npm run check` and `npm test` before every push.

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
- **Everything is read and written as the signed-in person**, never as the
  app. The Worker holds no token of its own.
- **Nothing reaches Sentry or PostHog that carries a token:** no request or
  response bodies, cookies or query strings.

## Icons

Icons are GitHub's own, from `@primer/octicons`, drawn with `Icon` in
`src/components/Icon.tsx` under the name Octicons gives them. To use one that
is not listed there yet, add its import to that file. Do not draw an icon by
hand.

## Working with GitHub's API

- Every request goes through the `GitHub` client in `src/github/app.ts`,
  which is a thin layer over Octokit. Sign-in uses `@octokit/oauth-methods`.
  Do not hand-write what an Octokit package already does.
- Projects are read and written through GraphQL. Do not move project items to
  REST: it lists nothing to an app installation here.
- A value from an address or a form is checked against a strict pattern
  before it goes into a GraphQL variable or a search query. See
  `ORGANIZATION` and `NODE_ID` in `src/index.ts`.
- A query or mutation is written with `graphql(...)` from
  `src/github/generated`, as one whole document with a name of its own.
  Shared parts are named fragments, never strings stitched in. After
  changing one, run `npm run generate`: it checks every document against
  GitHub's schema as Octokit publishes it (`@octokit/graphql-schema`), and
  writes the types of its variables and its answer. Commit what it writes;
  the checks fail when it is out of date. Do not write an answer's type by
  hand.
- What GitHub has that the published schema lacks goes in
  `src/github/schema-ahead.graphql`, and leaves it once the package catches
  up: the generator stops on a field declared twice.
- No GraphQL variable is named `query`, `method` or `url`: Octokit keeps
  those names for itself.
- A page's read passes `partial` so that one withheld field does not blank
  the page.

## Structure

[How it is built](docs/architecture.md#layout-of-the-code) lists the layers.
Keep to them:

- A route builds no markup, and a page or component never calls `fetch` or
  reads the request.
- Components take the models from `src/github/`, never GitHub's raw answers.
- Before writing markup in a page, look at `/components` (`src/pages/Components.tsx`).
  Reuse a component, or extend one, before adding a class to a page.
- A new component is `src/components/Name.tsx` with `Name.css` beside it,
  added to `src/styles/index.ts` and drawn on the components page. Its
  classes start with its name.
- Colors come only from `src/styles/tokens.css`. A stylesheet names no color
  of its own.
- Browser script lives in `src/client/` as its own file, is listed in
  `src/assets.ts`, and is passed to `Layout` through `scripts`. No script in
  markup, and no `on...` attributes.
- Every value from GitHub is rendered as JSX text or an attribute, which
  escapes it. `dangerouslySetInnerHTML` is for GitHub's own sanitized HTML
  only.
- A request that changes something is a `POST` and is refused unless its
  `Origin` is this site.

### Adding a section

1. `src/github/<thing>.ts`: read it from GitHub and return a typed model.
2. `src/pages/<Thing>.tsx`: arrange components around that model.
3. `src/routes/<things>.tsx`: the routes, mounted in `src/index.ts`. A list
   reads across `scopeOf(c).selected`; one record lives under `/:org/...`.
4. One entry in `SECTIONS` in `src/components/Layout.tsx`.
5. `test/<things>.test.ts`, with GitHub's answers added to `test/support.ts`.

## Tests

Tests call `app.request()` with a fake `fetch` (`fakeGitHub` in
`test/support.ts`), one test file per route file. Test what a person would see or what GitHub is sent.
Do not pin a static mapping, such as which constant names which color.

## Commits and pull requests

Conventional Commit titles. A pull request says what changed and why; it does
not list test counts or who approved it. When a change relies on the shape of
an external API, link that API's documentation in the body. A commit or pull
request written by an AI agent carries a co-author trailer naming it.

## Documentation

Keep the README short. A new setting, page or rule updates the matching page
in `docs/`.
