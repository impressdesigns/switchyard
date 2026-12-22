# Switchyard

Where every track meets: board, PRs, test reports, MCP.

A small site, on a Cloudflare Worker, that shows the work tracked in GitHub.
GitHub is the only data store: every page is read from the GitHub API and every
change is written straight back to it.

Today it shows one organization project as a board. Drag a card to another
column and the project's field changes on GitHub.

## Set up

1. Create a GitHub App in your organization with the organization permission
   **Projects: read and write** and the repository permissions **Issues: read**
   and **Pull requests: read**. Install it on the organization.
2. Generate a private key for the app. The Worker reads the `.pem` file as
   GitHub downloads it.
3. Copy `.dev.vars.example` to `.dev.vars` and fill it in, then name the
   organization and the project to show:

   ```sh
   export GITHUB_ORG=your-org GITHUB_PROJECT_NUMBER=1
   npm install
   npm run types
   npm run dev
   ```

To deploy, set the three secrets with `cf workers secret put` and run
`npm run deploy` with `GITHUB_ORG` and `GITHUB_PROJECT_NUMBER` in the
environment. Set `SWITCHYARD_DOMAIN` as well to serve the Worker on a custom
domain and turn its workers.dev address off.

## Access

The Worker has no sign-in of its own. Anyone who can reach it can read the
board and move cards, so put it behind Cloudflare Access before deploying it.

## Telemetry

Both are off until you set their secrets with `cf workers secret put`.

- `SENTRY_DSN` turns on Sentry errors, traces and logs. Request and response
  bodies are never sent.
- `POSTHOG_PROJECT_TOKEN` turns on two PostHog events, `board viewed` and
  `card moved`. Behind Cloudflare Access they carry the signed-in email;
  otherwise they are anonymous.

## Checks

```sh
npm run check
npm test
```
