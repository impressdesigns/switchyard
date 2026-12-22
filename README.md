# Switchyard

Where every track meets: board, PRs, test reports, MCP.

A small site, on a Cloudflare Worker, that shows the work tracked in GitHub.
GitHub is the only data store: every page is read from the GitHub API and every
change is written straight back to it.

Today it shows, for each organization the GitHub App is installed on, a
dashboard of open work and every project with its saved views, as a board, a table or a roadmap. Drag a card to another
column and the project's field changes on GitHub.

- [Set up and deploy](docs/setup.md)
- [Sign-in and organizations](docs/sign-in.md)
- [Telemetry](docs/telemetry.md)
- [How it is built](docs/architecture.md)
- [Compatibility with GitHub](docs/compatibility.md)
- [Contributing](CONTRIBUTING.md)

Licensed under [Apache-2.0](LICENSE).
