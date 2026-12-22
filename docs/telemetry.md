# Telemetry

Both are off until their secret is set on the Worker.

## Sentry

`SENTRY_DSN` turns on errors, traces and logs. Request and response bodies,
cookies and URL query strings are never sent: GitHub's answers carry access
tokens, and the sign-in callback carries a one-time code in its address.

`SENTRY_ENVIRONMENT`, a build variable, names the environment.

## PostHog

`POSTHOG_PROJECT_TOKEN` turns on a handful of events, one per page view or
change: `dashboard viewed`, `projects viewed`, `project viewed`, `project edited`, `issue viewed`,
`issue edited`, `issue opened`, `pull request viewed`, `pull request edited`,
`list viewed`, `repository edited`, `card moved` and `signed in`. Behind Cloudflare Access they carry the signed-in email;
otherwise they are anonymous and make no person profile.
