# Compatibility with GitHub

Switchyard is another face for the work GitHub tracks. This page says how
close to GitHub's own pages it aims to be, part by part, so a missing feature
can be told from one that was never a goal.

## The goals

| Part of GitHub                                             | Goal                                        |
| ---------------------------------------------------------- | ------------------------------------------- |
| Projects                                                   | Everything. This is what Switchyard is for. |
| Issues                                                     | Everything.                                 |
| Pull requests: conversation, checks, reviewers, merging    | The common things, kept working.            |
| Pull requests: the diff and reviewing on it                | Left out for now.                           |
| Notifications                                              | Later.                                      |
| Everything else (code, Actions, releases, wikis, settings) | Not a goal.                                 |

"Everything" means every piece of data on the page can be read and changed
here, without a trip to GitHub, wherever GitHub's API allows it.

## Projects and issues: everything

These pages are built to match GitHub's, including the newer parts: issue
types, issue fields, planning statuses, sub-issues, the blocked-by, blocking
and related links, and artifacts. For projects that means every layout
(board, table, roadmap), saved views with their filters, grouping, slicing and
sorting, changing a field in place, and adding, archiving and removing items.

A gap here is a bug or work not yet done. It is worth an issue.

## Pull requests: the common things

A pull request's page covers what a day of work touches: the description and
conversation, reviewers and their verdicts, labels and other side column data,
checks and commit statuses, sending a review as a whole (approve, request
changes or comment), and merging, auto-merge, updating the branch, draft and
ready, close and reopen.

Rarer controls are added when they are cheap. A gap here is worth an issue,
and may be answered with "use GitHub for that".

## The diff and reviewing on it: left out for now

Reading the changes line by line, commenting on a line, suggested changes,
review threads and resolving them, marking files viewed, and the commit by
commit view are not built. The page lists the changed files and links to the
diff on GitHub, and a review shows how many comments it left on the code with
a link to them.

GitHub's API covers all of this, so it can be built. It is a large piece of
interface on its own and is set aside until the rest is done.

## What GitHub's API does not allow

These cannot be built on the public API as it stood in December 2026. If
GitHub adds them, they move up this page.

| Feature                                                             | Why not                                                                                                                                                                                                                         |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Uploading an image or file into a comment or description            | There is no public upload endpoint for attachments. A link to a file hosted elsewhere works.                                                                                                                                    |
| Converting an issue to a discussion                                 | The API has no call for it.                                                                                                                                                                                                     |
| Creating or editing saved replies                                   | A person's saved replies can be read, not written.                                                                                                                                                                              |
| Creating or editing a project's built-in workflows                  | A project's workflows can be read and deleted, nothing more.                                                                                                                                                                    |
| A project's insights and charts                                     | Not in the API.                                                                                                                                                                                                                 |
| Saving a view's grouping, sorting or slicing                        | A saved view's name, layout, filter and shown fields can be written. Its grouping and sorting can only be read, so here they change through the address.                                                                        |
| A saved view's slice field and a roadmap's date fields              | Not in the API. A roadmap here starts from the project's first date fields.                                                                                                                                                     |
| Pages that update themselves the moment something changes on GitHub | GitHub gives a browser no feed of changes. A page here shows what GitHub held when it was loaded. Following changes would take webhooks and a store, and Switchyard [keeps no store](architecture.md#github-is-the-only-store). |
| A feature GitHub has just released                                  | New features often reach GitHub's pages before its API. Switchyard can only follow the API.                                                                                                                                     |

Two more limits come from how Switchyard signs in rather than from the API:

- A person sees and changes only what both they and the installed GitHub App
  may. An organization or repository the app is not installed on does not
  appear. See [Sign-in and organizations](sign-in.md).
- Preview parts of the API, such as planning statuses and artifacts, can
  change or go away without notice, and Switchyard's use of them with them.
