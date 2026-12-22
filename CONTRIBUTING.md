# Contributing to Switchyard

## Set up

You need the Node version in `.nvmrc`, and npm. [Set up and deploy](docs/setup.md) covers the GitHub
App and the settings the dev server reads.

```sh
npm install
npm run dev
```

## Before a pull request

```sh
npm run lint    # formatting and lint, with Biome (npm run format fixes what it can)
npm run check   # generate the Worker's types, then type-check
npm run generate # after changing a GitHub query: check it and write its types
npm test        # the tests, against a stand-in for GitHub
npm run build   # build the Worker
```

- A change in behavior comes with a test. Tests drive the app through its
  routes with a fake `fetch` standing in for GitHub; see `test/`.
- Look at a page you changed, in light and dark.
- Titles follow [Conventional Commits](https://www.conventionalcommits.org):
  `feat(board): ...`, `fix(auth): ...`, `docs: ...`.
- Pull requests are squash-merged, so the pull request's title becomes the
  commit.

## What belongs here

Switchyard is meant to be useful to any organization on GitHub. Nothing in
the repository names a particular organization, domain or person: those come
from the deployment's settings.

It keeps no data of its own. [How it is built](docs/architecture.md) explains
the rule and what to reach for instead of a database.

## Documentation

The README says what the project is and links onward. Anything longer goes in
`docs/`, one page per subject. Document what the project does, not what it
does not do.
