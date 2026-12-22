# Set up and deploy

## The GitHub App

1. Create a GitHub App, in an organization or an enterprise, with:
   - the organization permission **Projects: read and write**;
   - the repository permissions **Issues: read** and **Pull requests: read**.
2. Install it on each organization the site should show.
3. Generate a private key for the app. The Worker reads the `.pem` file as
   GitHub downloads it.

For GitHub sign-in, which most deployments want, see
[Sign-in and organizations](sign-in.md).

## Run it locally

1. Copy `.dev.vars.example` to `.dev.vars` and put the private key in it.
2. Name the app and the organization in the environment, then start it:

   ```sh
   export GITHUB_ORG=your-org
   export GITHUB_APP_ID=123456 GITHUB_APP_INSTALLATION_ID=12345678
   npm install
   npm run dev
   ```

## Deploy

`cloudflare.config.ts` reads the deployment's settings from the environment
of the build, so the repository names no organization or domain. Set them
where the build runs:

| Variable                     | Value                                                                              |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| `GITHUB_APP_ID`              | The app's ID.                                                                      |
| `GITHUB_APP_CLIENT_ID`       | The app's client ID, for GitHub sign-in. Optional.                                 |
| `GITHUB_ORG`                 | The organization to show without sign-in.                                          |
| `GITHUB_APP_INSTALLATION_ID` | The ID of the app's installation on that organization.                             |
| `SWITCHYARD_DOMAIN`          | A custom domain to serve on; the workers.dev address is then turned off. Optional. |
| `SENTRY_ENVIRONMENT`         | Optional.                                                                          |

Secrets are set on the Worker, never in the build:

| Secret                                | Value                                                  |
| ------------------------------------- | ------------------------------------------------------ |
| `GITHUB_APP_PRIVATE_KEY`              | The app's private key.                                 |
| `GITHUB_APP_CLIENT_SECRET`            | The app's client secret, for GitHub sign-in. Optional. |
| `SENTRY_DSN`, `POSTHOG_PROJECT_TOKEN` | See [Telemetry](telemetry.md). Optional.               |

```sh
cf workers secret put GITHUB_APP_PRIVATE_KEY
npm run deploy
```

A variable set on the Worker's own settings page is overwritten by the next
deploy: the build's environment is the place for them.

The `/session` page shows the deployed version and which settings are set.
