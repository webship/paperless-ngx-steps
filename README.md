# paperless-ngx-steps

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/paperless-ngx-steps) · [GitHub](https://github.com/webship/paperless-ngx-steps) · [Issues](https://github.com/webship/paperless-ngx-steps/issues) · [Releases](https://github.com/webship/paperless-ngx-steps/releases) · [Docs](https://webship.co/docs/webship-js/2.0.x/paperless-ngx-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

<p align="center"><img src="https://raw.githubusercontent.com/webship/paperless-ngx-steps/2.0.x/assets/logo.svg" alt="Paperless-ngx logo: this pack supports Paperless-ngx" width="96"></p>

Cucumber step definitions for Paperless-ngx, for [webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser
automation harness built on Playwright and Cucumber-js.

Paperless-ngx keeps a society's or a household's papers: it reads each document (its text, or OCR), files it under
tags, correspondents and document types, and finds it again. The steps drive its own pages the way a person does, and
keep every password, the session cookie and the CSRF tokens out of their words, their messages, their failures and the
reports:

- **signing in and out:** as the admin or as another user (their passwords read from files only you can read); what
  the side menu offers a user, and the pages the archive refuses them; its session and CSRF cookies safe for the
  scheme (Secure on https);
- **the dashboard:** its count of documents in the inbox, and the inbox it leads to;
- **the document list:** filtered by a tag, a correspondent or a document type, searched in titles and content or in
  titles only, sorted by a field either way, shown as a table, small cards or large cards, its count, and a document
  shown before another;
- **tags on documents:** added to or taken from documents named by their exact titles, through the bulk editor and
  its confirmation;
- **one document:** opened from the list, its tabs, its title typed with the save state and the unsaved-changes
  warning (kept or discarded), its notes added and deleted, its content;
- **uploads:** a file uploaded and waited for until the archive has consumed it, and a document deleted for good (to
  the trash, then out of it): one document, by its exact title, never a guess;
- **dark mode:** turned on and off in the settings, and the colours the archive is shown in.

Every document a scenario uploads, every note it adds and every tag it changes is put back at its end, through the
archive's own API as its admin: only what the scenario made or changed, nothing else.

No step phrase names the platform: a scenario reads `When I filter the documents by the tag "Bills"` and `Then the
document archive should warn me of unsaved changes`.

## Requirements

- Node.js 24 or newer.
- webship-js 2.0.20 or newer.
- A Paperless-ngx archive and its admin's password in a file only you can read. The pack is proven on Paperless-ngx
  **3.5.1** (the latest) and **3.4.2** (the minor before), from the official image on GHCR by digest.

### Lines

A scenario tagged `@v35` needs 3.5 or later (notes are Markdown, shown formatted, from 3.5). On an earlier archive the pack
skips it by name (the archive's version comes from its API): it shows as skipped in the run and the report, never as
passed.

## Install

```bash
npm install --save-dev webship-js @webship-js/paperless-ngx-steps
```

List its step definitions in `cucumber.js`, after webship-js's own, and tell it the admin and where the passwords are:

```js
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/paperless-ngx-steps/tests/step-definitions/**/*.js',
  'tests/step-definitions/**/*.js',
],
worldParameters: {
  launchUrl: 'https://papers.ddev.site',
  documentArchive: {
    username: 'admin',
    passwordFile: '.webship-paperless/admin-password',       // or PAPERLESS_PASSWORD_FILE in the environment
    userPasswordFile: '.webship-paperless/users-password',   // the other users'; the admin's file when left out
  },
},
```

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-paperless-ngx`](https://webship.co/docs/webship-workspace/1.0.x/plugins/paperless-ngx) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-paperless-ngx#install).

## Quick start

```gherkin
Feature: Finding the bills

  Scenario: The bills of one supplier
    Given I am signed in to the document archive as its admin
    When I filter the documents by the tag "Bills"
    And I filter the documents by the correspondent "Green Valley Seeds"
    Then the document list should count 2 documents
    When I open the document "invoice-seeds-2026-03"
    Then the document's content should read "Total due: 18.00"
```

## From nothing to a green run

```bash
git clone https://github.com/webship/paperless-ngx-steps.git && cd paperless-ngx-steps
npm ci && npx playwright install chromium
( umask 077 ; openssl rand -hex 16 > ~/.paperless-demo-password ; openssl rand -hex 32 > ~/.paperless-demo-secret )
PAPERLESS_DEMO_PASSWORD_FILE=~/.paperless-demo-password PAPERLESS_DEMO_SECRET_FILE=~/.paperless-demo-secret \
  bash .github/scripts/build-demo.sh 3.5.1             # the demo at http://127.0.0.1:8790 (3.4.2: 8791, LINE=3.4.2)
PAPERLESS_PASSWORD_FILE=~/.paperless-demo-password npx cucumber-js
PAPERLESS_PASSWORD_FILE=~/.paperless-demo-password npm run test:must-fail
bash .github/scripts/remove-demo.sh 3.5.1
```

### The demo

`.github/scripts/build-demo.sh` runs the official image by digest (its web server, task worker, consumer and scheduler
in one container) with Redis 8.4 by digest beside it as its task broker, on a network of their own:

- **SQLite, not PostgreSQL.** Redis is needed anyway (the broker of its task worker); its database is its own SQLite
  file, as the image supports. For a demo of a few documents PostgreSQL would be one more server and some 300 MB more
  for nothing the steps check.
- **Capped.** The app at 1280 MB (it touches 1 GB while it runs its migrations at the first start, then rests near
  660 MB), Redis at 64 MB; one web server worker, one task worker, one thread each.
- **Documents made here.** `demo/make-documents.py` writes six made-up one-page PDFs of an allotment society (two
  invoices, a receipt, a letter, a notice, the minutes of a meeting) from nothing: nothing is fetched from anywhere.
  They carry a text layer, so the archive reads them without OCR. The build copies them into the archive's consume
  folder and waits until it has consumed them: their filing (tags, correspondents, types) is the archive's own
  matching, set up by `demo/paperless-demo.py`.
- **Users.** `demo/paperless-demo.py` (run in the archive's own Django shell) makes the admin and a `reader`, their
  password read on its input from a file only you can read, never on a command line or in the environment. The reader
  may view its own UI settings and nothing else, as the archive's own e2e suite's viewer: its menu offers only the
  dashboard. Because it may not change those settings, the archive shows it an "Error migrating update checking
  setting" notice at sign-in; that notice is the archive's, harmless, and not something the steps rely on.

`tests/files/receipt-netting.pdf` is the file the suite uploads (`python3 demo/make-documents.py --uploads tests/files`
makes it again).

### What the suite tests

13 scenarios in `tests/features/`: the admin's and a reader's sessions and what each may open, the dashboard's inbox,
filters, searches, sorts and the three ways of showing the list, a tag added to and taken from two documents, an
unsaved title kept from being lost, a document's content and a note, a document's history, a note in Markdown (`@v35`), an upload read and
deleted for good, and dark mode. Run twice, it passes twice: what a scenario changes is put back at its end.

The scenarios tagged `@demo` read the demo's own documents, filing and reader; the others (the admin's session, an
upload deleted for good, dark mode) hold on any archive, a new one too: `CUCUMBER_TAGS="not @wip and not @must-fail
and not @demo"` runs those against an archive of your own (the Webship Workspace's plugin proves it so).

## Users and roles

The accounts this suite signs in as, each with a real role of Paperless-ngx (the build makes them with its own tools).

| User | Role in Paperless-ngx | What they can do |
| --- | --- | --- |
| `admin` | superuser | Everything |
| `reader` | user, view-only permissions | Views documents only |

Roles as Paperless-ngx documents them: https://docs.paperless-ngx.com/usage/#permissions

## Settings

All in `worldParameters.documentArchive` of `cucumber.js`:

| Setting | Default | What it is |
| --- | --- | --- |
| `username` | `admin` | The admin's username. |
| `passwordFile` | (none) | A file holding the admin's password; `PAPERLESS_PASSWORD_FILE` in the environment wins. |
| `userPasswordFile` | `passwordFile` | A file holding the password of the other users a feature signs in as; `PAPERLESS_USER_PASSWORD_FILE` wins. |

## Steps

### `paperless-session.steps.js` (7)

- `Given I am signed in to the document archive as its admin`
- `Given I am signed in to the document archive as "<user>"`
- `When I sign out of the document archive`
- `Then I should be signed out of the document archive`
- `Then the document archive's menu should offer "<item>"` / `should not offer`
- `Then the document archive should not let me open its "<page>" page` (documents, settings, tags, …)
- `Then the document archive's cookies should be safe for its scheme` (SameSite on both, Secure on https, the session cookie HttpOnly)

### `paperless-documents.steps.js` (13)

- `Then the dashboard should count <n> documents in the inbox`
- `When I follow the inbox count on the dashboard`
- `When I filter the documents by the tag "<name>"` (or `the correspondent`, `the document type`)
- `When I reset the document filters`
- `When I search the documents for "<text>"` (optionally `in their titles`)
- `Then the document list should count <n> documents` (`one document`, `no documents`)
- `Then the document list should show "<title>"` / `should not show`
- `When I sort the documents by "<field>"` (optionally `from last to first`)
- `Then the document list should show "<A>" before "<B>"`
- `When I show the documents as a table` (or `small cards`, `large cards`)
- `Then the documents should be shown as a table` (or `small cards`, `large cards`)
- `When I add the tag "<tag>" to the documents "<A>" and "<B>"` / `When I remove the tag "<tag>" from the document "<A>"`
- `Then the document "<title>" should have the tag "<tag>"` / `should not have`

### `paperless-document.steps.js` (20)

- `When I open the document "<title>"`
- `When I open the "<tab>" tab of the document`
- `Then the "<tab>" tab of the document should be selected`
- `When I change the document's title to "<title>"`
- `Then the document's changes should be ready to save` / `should not be`
- `When I close the document`
- `Then the document archive should warn me of unsaved changes`
- `When I keep editing`
- `When I discard the document's changes`
- `Then the document's title should be "<title>"`
- `When I add the note "<text>" to the document`
- `When I delete the note "<text>" of the document`
- `Then the document should have <n> notes`
- `Then the document's notes should show "<words>" in bold` (3.5 and later)
- `Then the document's content should read "<text>"`
- `When I upload the document "<file>" to the document archive`
- `Then the document archive should have a document "<title>"` / `should not have`
- `When I delete the document "<title>" for good`
- `When I turn dark mode on in the document archive's settings` (or `off`)
- `Then the document archive should be shown in dark mode` (or `light mode`, `the system's colours`)

Each step's JSDoc in `tests/step-definitions/` gives five examples of its phrasing.

### Typed, not filled

The archive's document form counts a change only from keys: a value set at once (Playwright's `fill`) leaves its
"Save" button off and no warning on close. The steps that edit a document type their text key by key. The sign-in is
the exception, on purpose: its password is set on its field from inside the page (see Secrets).

### One document, never a guess

A step that acts on a document names it by its exact title. When no document has the title, or more than one has it,
the step stops and says so. Deleting for good empties the trash of that one document only (its row matched by its
exact title, and its id checked through the API), and the end-of-scenario cleanup removes only the documents the
scenario uploaded, each by its exact title and file name.

## Secrets

- The passwords are read from their files at the run, and never written anywhere by the pack.
- The sign-in sets the password on its field from inside the page, never through an action that types it (an
  action's arguments are what a trace keeps): `npm run test:secrets` checks every step file for it, and fails on a
  `fill`, `type` or `pressSequentially` of a password.
- The admin's API requests (to find a document by its exact title and to put back what a scenario changed) use basic
  authentication in Playwright's own request context, never the page.
- The session cookie's value, the CSRF cookie, a form's CSRF token and a basic authentication header are masked in
  every failure (with webship-js's own `Page:` line), in webship-js's list of the browser's errors, and in the reports.
- No Playwright trace and no HAR file: they would keep the session cookie and the sign-in's form.
- `npm run test:must-fail` scans the runs' output and reports for the admin's password and the shapes of a session
  cookie, a CSRF token and a basic authentication header.

## What a run leaves behind

The reports in `tests/reports/`, and a screenshot of a failed step in `screenshots/`. On the archive: nothing: the
documents a scenario uploaded are deleted for good, its notes deleted, its tag changes undone, and a settings change is
never saved.

## Licence of the platform

Paperless-ngx is GPL-3.0. This pack is MIT and carries no code of it: the flows of its own Playwright e2e suite
(`src-ui/e2e`: the dashboard, the document list, the document's details, the settings, a user's permissions) were read
and turned into steps written here, against a demo of made-up documents.

## Phrases shared with other packs

None: every step names "the document archive", its document list, a document or the dashboard's inbox.

## Testing this package

```bash
npm run test:examples     # each step's five examples match its own definition only
npm run test:paths        # a feature named on the command line runs alone
npm run test:secrets      # no step types a password through an action (a trace would keep it)
npx cucumber-js --dry-run # no undefined or ambiguous step
npx cucumber-js           # the suite (the demo up, PAPERLESS_PASSWORD_FILE set)
npm run test:must-fail    # the assertions that must fail, each with its message and a hint, and the leak scan
```

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.
