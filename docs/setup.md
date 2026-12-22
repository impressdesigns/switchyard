# Set up and deploy

## The GitHub App

1. Create a GitHub App, in an organization or an enterprise, with:
   - the organization permission **Projects: read and write**;
   - the repository permissions **Issues: read** and **Pull requests: read**;
   - the callback URL `https://<your domain>/auth/github/callback`.
2. Install it on each organization the site should show.
3. Generate a client secret for the app. No private key is needed.

[Sign-in and organizations](sign-in.md) says what people then see.

## Run it locally

1. Copy `.dev.vars.example` to `.dev.vars` and put the client secret in it.
2. Add `http://localhost:5173/auth/github/callback`, or wherever `npm run dev`
   serves, to the app's callback URLs.
3. Name the app in the environment, then start it:

   ```sh
   export GITHUB_APP_CLIENT_ID=Iv23example
   npm install
   npm run dev
   ```

## Deploy

`cloudflare.config.ts` reads the deployment's settings from the environment
of the build, so the repository names no organization or domain. Set them
where the build runs:

| Variable               | Value                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------- |
| `GITHUB_APP_CLIENT_ID` | The app's client ID.                                                               |
| `SWITCHYARD_DOMAIN`    | A custom domain to serve on; the workers.dev address is then turned off. Optional. |
| `SENTRY_ENVIRONMENT`   | Optional.                                                                          |

Secrets are set on the Worker, never in the build:

| Secret                                | Value                                    |
| ------------------------------------- | ---------------------------------------- |
| `GITHUB_APP_CLIENT_SECRET`            | The app's client secret.                 |
| `SENTRY_DSN`, `POSTHOG_PROJECT_TOKEN` | See [Telemetry](telemetry.md). Optional. |

```sh
cf workers secret put GITHUB_APP_CLIENT_SECRET
npm run deploy
```

A variable set on the Worker's own settings page is overwritten by the next
deploy: the build's environment is the place for them.

The `/session` page shows the deployed version and which settings are set.
