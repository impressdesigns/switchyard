# Switchyard

Where every track meets: board, PRs, test reports, MCP.

A small site, on a Cloudflare Worker, that shows the work tracked in GitHub.
GitHub is the only data store: every page is read from the GitHub API and every
change is written straight back to it.

Today it shows, for each organization the GitHub App is installed on, a
dashboard of open work and every project as a board. Drag a card to another
column and the project's field changes on GitHub.

## Set up

1. Create a GitHub App in your organization with the organization permission
   **Projects: read and write** and the repository permissions **Issues: read**
   and **Pull requests: read**. Install it on the organization.
2. Generate a private key for the app. The Worker reads the `.pem` file as
   GitHub downloads it.
3. Copy `.dev.vars.example` to `.dev.vars` and put the private key in it.
4. Name the app, the organization and the project in the environment, then
   start it:

   ```sh
   export GITHUB_ORG=your-org
   export GITHUB_APP_ID=123456 GITHUB_APP_INSTALLATION_ID=12345678
   npm install
   npm run dev
   ```

## Deploy

`cloudflare.config.ts` reads the deployment's settings from the environment
of the build, so set them there:

| Variable | Value |
| --- | --- |
| `GITHUB_ORG` | The organization to show without sign-in. |
| `GITHUB_APP_ID` | The app's ID. |
| `GITHUB_APP_INSTALLATION_ID` | The ID of the app's installation on that organization. |
| `GITHUB_APP_CLIENT_ID` | Optional. The app's client ID, for GitHub sign-in. |
| `SWITCHYARD_DOMAIN` | Optional. A custom domain to serve on; the workers.dev address is then turned off. |
| `SENTRY_ENVIRONMENT` | Optional. |

Set the private key on the Worker with
`cf workers secret put GITHUB_APP_PRIVATE_KEY`, then run `npm run deploy`.

## Sign-in

As set up above, the Worker has no sign-in of its own and everything is read
and changed as the app. Anyone who can reach it can see the organization's
projects and move cards, so put it behind something like Cloudflare Access.

To have people sign in with GitHub instead:

1. In the app's settings, add the callback URL
   `https://<your domain>/auth/github/callback`.
2. Set `GITHUB_APP_CLIENT_ID` in the build's environment.
3. Generate a client secret and set it on the Worker with
   `cf workers secret put GITHUB_APP_CLIENT_SECRET`.

Every page then asks for sign-in first. Everything is read and changed with
the signed-in person's own token: GitHub shows them only what they may see,
allows only what both they and the app may do, and records each change under
their name. The session is an encrypted cookie; nothing is stored on the
server.

With sign-in, the site is not tied to one organization. A person sees every
organization where the app is installed and they have access, whether there
is one or hundreds, inside an enterprise or not: install the app on another
organization and it appears. `GITHUB_ORG`, `GITHUB_APP_INSTALLATION_ID` and
the private key are then not used.

## Telemetry

Both are off until you set their secrets on the Worker.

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
