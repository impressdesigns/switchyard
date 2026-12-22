# Sign-in and organizations

## Without sign-in

With only the app's ID, installation and private key set, the Worker has no
sign-in of its own. It shows one organization, `GITHUB_ORG`, and reads and
changes everything as the app. Anyone who can reach it can see that
organization's projects and move cards, so put it behind something like
Cloudflare Access.

## With GitHub sign-in

1. In the app's settings, add the callback URL
   `https://<your domain>/auth/github/callback`.
2. Set `GITHUB_APP_CLIENT_ID` in the build's environment.
3. Generate a client secret and set it on the Worker with
   `cf workers secret put GITHUB_APP_CLIENT_SECRET`.

Every page then asks for sign-in first. Everything is read and changed with
the signed-in person's own token: GitHub shows them only what they may see,
allows only what both they and the app may do, and records each change under
their name.

The session is an encrypted cookie, keyed from the client secret; nothing is
stored on the server. Rotating the client secret signs everyone out. The
`/session` page shows a person their own session.

## Organizations

With sign-in, the site is not tied to one organization. A person sees every
organization where the app is installed and they have access, whether there
is one or hundreds, inside an enterprise or not. Install the app on another
organization and it appears; there is no list to keep. `GITHUB_ORG`,
`GITHUB_APP_INSTALLATION_ID` and the private key are then not used.

The dashboard and the lists read across organizations. A menu in the header
chooses which ones, up to ten at a time, and every one is chosen until a
person changes it. The choice is kept in a cookie in that browser. A single
record, such as a project's board, lives under `/orgs/<organization>`.
