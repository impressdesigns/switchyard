# Sign-in and organizations

## Sign-in

Every page asks for sign-in with GitHub first. Everything is read and changed
with the signed-in person's own token: GitHub shows them only what they may
see, allows only what both they and the app may do, and records each change
under their name. The Worker holds no token of its own.

The session is an encrypted cookie, keyed from the client secret; nothing is
stored on the server. Rotating the client secret signs everyone out. The
`/session` page shows a person their own session.

## Organizations

The site is not tied to one organization. A person sees every organization
where the app is installed and they have access, whether there is one or
hundreds, inside an enterprise or not. Install the app on another
organization and it appears; there is no list to keep.

The dashboard and the lists read across organizations. A menu in the header
chooses which ones, up to ten at a time, and every one is chosen until a
person changes it. The choice is kept in a cookie in that browser. A single
record, such as a project's board, lives under `/orgs/<organization>`.
