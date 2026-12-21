# CLAUDE.md - Expense Tracker

## What it is
A personal expense tracker (Next.js 14 App Router, TypeScript, Tailwind). Built as Assignment 1 of the
Vanderbilt course "Claude Code: Software Engineering with Generative AI Agents", and used as the
base for the Best-of-N pattern exercises. Public GitHub repository (`t605/ExpenseTracker`) with a live site on
GitHub Pages. Publishing was cleared with the course instructor by email on 2026-10-01 (keep that email: the Coursera
Honor Code forbids sharing assignment solutions unless the instructor or assessment allows it). License: MIT.

## Decisions (do not "correct")
- **Next.js 14 pinned**, as the assignment specifies. Do not upgrade to the newest Next.js.
- **vitest 3, not 5**: vitest 5 needs `@types/node` 22+, which conflicts with the Next 14 scaffold.
- **Money is whole cents** (`amountCents`), parsed from text, never floats. Display only via `formatCurrency`.
- **Dates are `YYYY-MM-DD` strings in local time.** Never `new Date("2026-10-01")` (that is UTC and can
  shift the day). Use `lib/format.ts`.
- **Fixed month names** in `lib/format.ts`, not `toLocaleDateString`, so text is identical everywhere.
- **Storage (stage 2, Dec 2026): Firestore after Google sign-in, localStorage without Firebase settings.**
  `AuthProvider` status `local` (no `NEXT_PUBLIC_FIREBASE_*` settings) keeps the old browser mode: read in an
  effect, nothing written back before the first successful read. With settings, `AuthGate` shows the sign-in
  panel (except `/shared`), and `ExpensesProvider` follows `users/{uid}/expenses/{id}` with `onSnapshot`; writes
  go to Firestore and come back through the listener. `firestore.rules` = owner only, fields checked like
  `lib/validation.ts` (keep both in step). Settings live in `.env.local` / Actions variables, never in the repo.
  Emulators: `npm run emulators` + `NEXT_PUBLIC_FIREBASE_EMULATORS=1` (project `demo-expense-tracker`).
  Browser data is not moved to the cloud. Currency choice, rates and Cloud-page state stay in localStorage.
- **No chart library.** Charts are plain SVG/CSS in `components/Charts.tsx`.
- **No dark mode.** Light only (`color-scheme: light`).
- CSV cells starting with `= + - @` get a leading apostrophe (spreadsheet formula injection).
- Fonts are the system stack on purpose: no network needed to build.
- **Currency (stage 1, Dec 2026): every expense stores its own currency** (ILS / USD / EUR) next to `amountCents`
  (`StoredExpense`, localStorage key `expense-tracker:v2`; old `v1` data is removed once with a notice). The top-bar
  choice is the DISPLAY currency: `lib/display.ts` converts through EUR with Frankfurter rates (`lib/rates.ts`,
  cached a day in `expense-tracker:rates`). Converted values are never written back. With no rates, amounts in another
  currency are shown as entered and left out of totals. Always format money with `useCurrency().formatMoney`.
- **Stable `data-testid` on every element the user works with.** Michael writes the automated UI tests himself;
  never rename or remove an existing testid.
- **The "Cloud" page (`/cloud`) is a SIMULATION.** No email is sent, no service is contacted, no credentials are
  asked for; the "connected account" is a fixed demo name. Say so in the UI (it does). Do not make it look real.
  Exception, and the real parts: the "This device" download, the report templates (real numbers), the SHA-256
  fingerprints, the share links and the QR codes.
- **Share links need no server:** the report is deflated into the `#fragment` of `/shared#...`. Consequences that
  are shown to the user: anyone with the link can read it, it cannot be recalled (Revoke works on this browser only),
  expiry is checked by the viewer page (courtesy, not security). Decoded links are untrusted: size-capped and
  validated in `lib/cloud/share.ts`.
- **Schedules cannot run while the page is closed.** They run while the app is open (every 30 s) and make up a
  missed run when the app is opened ("catch-up" in History). Do not claim real background jobs without a server.
- **Exports never overlap:** every export (manual or scheduled) goes through one serial queue
  (`lib/cloud/queue.ts`). An empty scheduled run is recorded as "skipped" (nothing sent). A failed scheduled run is
  NOT retried automatically (decision after the QA review, 2026-10-01). A share link is only created if the viewer's
  own limits accept it (`checkShareable`, max 5000 rows / 1 MB) and it decodes again.
- **Formatting is automatic: Prettier (printWidth 120, line endings left as they are).** A project-level PostToolUse hook
  (`.claude/settings.json` -> `.claude/hooks/format.mjs`) runs the LOCAL Prettier on every `.ts/.tsx/.mjs/.css/.json` file
  right after Claude edits or writes it. It never blocks an edit (always exit 0), skips node_modules/.next/out/package-lock
  and anything outside the project, and does not touch Markdown. `npm run format` / `npm run format:check` do the same by
  hand. It is deliberately NOT a CI gate, so a hand-edited file can never stop a deploy. After an edit, if the next Edit
  fails to match, Read the file first: the hook may have reformatted it.
- **One added dependency: `qrcode-generator`** (tiny, no dependencies) for real QR codes.
- Cloud settings/history/shares live in localStorage `expense-tracker:cloud:v1` (local mode) or `expense-tracker:cloud:v1:<uid>` per signed-in user (fix 2026-12-12: one key per user, the old shared key is removed on sign-in; Drive access is tied to the uid and dropped when the user changes), read in an effect and not written
  before the first successful read (same rule as the expenses).
- **Design: Dark SaaS Glass (stage 3, owner's choice 2026-12-11).** All colours are tokens: CSS variables in
  `app/globals.css`, named in `tailwind.config.ts` (`canvas`, `sunken`, `surface`, `elevated`, `glass`, `line`, `ink`,
  `soft`, `muted`, `accent`, `violet`, `ok`, `warn`, `danger`). Use these names, not Tailwind's `slate`/`indigo`/`white`.
  Only category colours (`lib/categories.ts`) and service badges (`lib/cloud/catalog.ts`) keep plain Tailwind colours.
  Text sits on solid panels (no blur behind text); filled buttons use `accent-strong`/`danger-strong` so white text stays
  readable. The logo is the owner's panda (`app/icon.png`, also the browser tab icon): never redraw, crop or recolour it.
  The design keeps every element and `data-testid`: it adds no controls.
- **JSON backup (stage 4a, 2026-12-11).** `lib/backup.ts`: file `{ app: "expense-tracker", version: 1, exportedAt,
  expenses: StoredExpense[] }`, every saved record as entered (not filtered, not converted). Import checks the whole file
  first (same limits as the form and `firestore.rules`, unknown fields refused, 5 MB / 10,000 records) and adds nothing
  if any record is wrong. Owner's rule (2026-12-11): a backup can be imported only once; if any of its ids is already
  saved, the whole file is refused with "already imported". Cloud import writes in Firestore batches (`saveExpenseDocs`).
  Test ids: `export-json`, `import-json`, `import-json-input`, `import-json-confirm`,
  `import-json-cancel`, `import-json-summary`, `import-json-error`, `import-json-already`,
  `import-json-close`.
- **Google Drive export (stage 4b, 2026-12-12).** Real, no server: `lib/drive.ts` calls Drive REST v3 from the browser
  (find-or-create folder path, multipart upload, plain error messages). The token comes from Firebase
  `reauthenticateWithPopup` with the extra scope `drive.file` (`lib/firebase/driveAccess.ts`), kept in memory only
  (~55 min), never in localStorage. The pop-up must open straight from a click: `connect("gdrive")` and
  `prepareExport("gdrive")` in `CloudProvider`. `DestinationInfo.real` marks real destinations (download, gdrive);
  only those drop the "(simulated)" wording. Owner setup: Drive API on, `drive.file` scope on the consent screen.
  New test ids: `export-run`, `export-access-error`, `connect-account`, `connect-error`.
- **Google Sheets export (stage 4c, 2026-12-12).** Real, no server: `lib/sheets.ts` calls Sheets REST v4
  `spreadsheets.create` (one "Report" tab, bold frozen header, amounts `^-?\d+\.\d{1,2}$` as numbers, text always as
  `stringValue` so nothing becomes a formula, bold totals row), then moves the file into the connection's folder with
  Drive v3 (`ensureDriveFolder` + `moveDriveFile` in `lib/drive.ts`; "My Drive" or empty = leave at the root; a failed
  move keeps the spreadsheet and says so). Same token and `drive.file` scope as Drive (`isGoogle` in `CloudProvider`).
  `HistoryEntry.link` (optional) holds the file's Google link, kept only if it is https on docs/drive.google.com.
  A sheets/gdrive connection saved with the demo account is dropped on load. Owner setup: Sheets API on.
  New test ids: `export-sheet-name`, `export-open-link`, `history-open-link`.

## Files
- **OneDrive export (stage 4d, 2026-12-12).** Real, no server, no SDK. `lib/oauth/popup.ts` is a generic OAuth2
  authorization-code + PKCE pop-up: `openSignInWindow()` must run synchronously from the click (about:blank first),
  then `runPkceLogin` sends it to the provider; the provider redirects to `/oauth-callback`
  (`app/oauth-callback/page.tsx` + `components/cloud/OAuthCallback.tsx`, listed in `AuthGate` PUBLIC_PATHS), which
  writes `{state, code}` to localStorage under `expense-tracker:oauth:<state>` and closes; the opener polls that key,
  checks the state and removes it (localStorage survives a COOP-severed opener). `lib/oauth/access.ts` keeps tokens in
  memory per provider + uid (`forgetAccess()` on every owner change). `lib/oauth/providers.ts` maps destinations to
  providers (`isOAuthDestination`). `lib/onedrive.ts`: Microsoft identity platform v2 `/common`, scopes
  `Files.ReadWrite.AppFolder User.Read`, Graph `PUT /me/drive/special/approot:/<folder>/<file>:/content` with
  `conflictBehavior=rename`; errors reuse `DriveError` (`expired` = ask again). Env `NEXT_PUBLIC_MS_CLIENT_ID`
  (workflow env + `.env.example`); empty = "not set up" message. `safeGoogleLink` became `safeFileLink` (also
  onedrive.live.com, 1drv.ms, *.sharepoint.com). Catalog: onedrive real, default folder `Reports`, new
  `folderHint`. New test ids: `oauth-callback`, `export-folder-hint`, `connection-folder-hint-<id>`.
- **Dropbox export (stage 4e, 2026-12-12).** Same pop-up as OneDrive (`OAUTH_PROVIDERS.dropbox`). `lib/dropbox.ts`:
  authorize `www.dropbox.com/oauth2/authorize` (`token_access_type=online`, scopes `files.content.write
  account_info.read`), token `api.dropboxapi.com/oauth2/token`, account `users/get_current_account` (no body), upload
  `content.dropboxapi.com/2/files/upload` with `Dropbox-API-Arg` `{path, mode:"add", autorename:true}` escaped to ASCII
  (`dropboxApiArg`). App-folder app: paths are relative to `Apps/<app name>`, so no web link is stored. Env
  `NEXT_PUBLIC_DROPBOX_APP_KEY`. Catalog: dropbox real, default folder `Reports`. Email is now the only demo.
- **Email (stage 4f, 2026-12-12).** Michael chose the free option: no server, `mailto:`. `lib/mail.ts`
  (`mailDraftFor`, `mailtoLink` encodes every part so nothing can add cc/bcc, body capped at 1500 chars,
  `openMailDraft`). In `doExport` the email branch downloads the CSV, then opens the mailto link; it throws for any
  trigger other than "manual". Email removed from `SCHEDULE_DESTINATIONS`, but old email schedules are still accepted
  by `sanitizeCloudState` (an existing test expects that). Catalog: email real, so every destination is real now; the
  "Partly demo" pill shows only while some destination is not real.
- `app/page.tsx` Dashboard, `app/expenses/page.tsx` list + filters + export, `app/layout.tsx` providers.
- `components/` UI. `ExpensesProvider` (data), `ExpenseActions` (add/edit/delete dialogs), `Toasts`.
- `lib/firebase/` config (env), client (starts Firebase, emulators), expenses (Firestore paths and reads/writes).
  `components/AuthProvider.tsx`, `AuthGate.tsx` (sign-in panel), `AuthMenu.tsx` (name + Sign out).
- `lib/` all logic and the only place with rules: `format`, `validation`, `filter`, `analytics`, `csv`, `storage`, `types`.
- `lib/currency.ts`, `lib/rates.ts`, `lib/display.ts`, `components/CurrencyProvider.tsx` (rates), `CurrencySelect.tsx`,
  `RatesBar.tsx` (rate date and errors), `ExpenseAmount.tsx` currency choice and conversion.
- `lib/cloud/` logic of the Cloud page: `templates` (Tax report, Monthly summary, Category analysis, Full data),
  `schedule`, `share`, `health` (pre-flight data check), `simulate`, `state` (validates saved data), `catalog`, `util`.
- `components/cloud/` UI: `CloudProvider` (state, scheduler), `CloudHub` (tabs), `ExportTab`, `SchedulesTab`,
  `ConnectionsTab`, `ConnectModal`, `SharesTab`, `QRCode`, `HistoryTab`, `SyncStatusBar`, `SharedViewer`.
  Routes: `app/cloud/page.tsx`, `app/shared/page.tsx`.
- `tests/lib.test.ts`, `tests/currency.test.ts`, `tests/cloud.test.ts` unit tests for `lib/`.

## Prompt for a similar project
Updated at the final wrap-up (2026-10-01), replacing the first version: the single prompt that would have reached this
result in the fewest rounds, with THIS project's real facts. The generic version for other projects is
`D:\Michael\AI\_Shared\prompt-template.md`.
```
Project: ExpenseTracker, a personal expense tracker (Next.js 14 App Router, TypeScript, Tailwind, localStorage only, no
backend) for the course "Claude Code: Software Engineering with Generative AI Agents" (Vanderbilt, on Coursera).
Baseline: branch n-pattern-a (commit 20d7743). Goal: build the same data-export feature three ways (Best-of-N), compare
them, then publish the best one like ClaudeCodeTipCalculator (public repo, GitHub Pages).

My environment: Windows. git is not on PATH (use GitHub Desktop's git.exe). My Excel uses ";" as the list separator
(Russian settings), so a comma CSV opens in one column unless its first line is "sep=,".
Data facts: descriptions contain Hebrew and Russian (no fixed-font PDF libraries). Money is whole cents. Dates are local
YYYY-MM-DD strings. Currency (shekel, dollar, euro) is a display symbol only, with no conversion.

All briefs, pasted now: V1 one "Export Data" button, CSV with Date, Category, Amount, Description. V2 local dialog: CSV,
JSON, PDF, date range, categories, preview, file name, summary, loading state. V3 cloud demo (email, Sheets, Dropbox,
OneDrive simulated), schedules, history, share links with QR codes, report templates (tax, monthly, category), sync
status, plus the currency choice.

Hard rules: branch names are exact (if one exists, rename the old one to <name>-old and tell me, never delete). Never push,
publish, delete or change GitHub settings: prepare, test, tell me what to click. Check the course honor code and ask the
instructor BEFORE anything becomes public (written OK from the instructor exists, 2026-10-01, for course assignments).
Label everything simulated in the UI and never contact a real service. No private data, keys or personal logo in a public repo.

How to work: read CLAUDE.md and the code first. Measure, do not guess. Test the production build with realistic data
(Hebrew, Russian, quotes, a "=" description, empty, a list over 5000 rows) at phone width. Before each commit run test,
typecheck, lint, format:check and build. Run git status --short before committing (I may have committed already). Run the
read-only qa-reviewer agent before each push and fix real findings with a test each. Read other branches with git or
temporary worktrees, never by switching my branch. Leave the test server running until I say stop.
At the end: the private Artifact summary, the list of what was NOT tested, and the best prompt.
```
Biggest detours it prevents: V3 brief arriving late; branch-name clashes; CSV opening in one column (semicolon Excel);
ambiguous "currency change" (display symbol only); unclear "original branch"; going public before the honor code was
checked; both of us committing the same changes.

## Running
`npm install`, then `npm run dev` (add `-- -p 3123` for another port).

## Testing
This is the QA plan. Work through the levels in order and report real numbers, never "should pass".

1. **Before every commit of code:** `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build` must all pass.
   `npm run format:check` must be clean (the Prettier hook formats after each edit; `npm run format` fixes the rest).
2. **A fix or feature needs a test.** Add a unit test for each new rule in `lib/` and for each bug fixed. Say what is NOT covered
   (components have no automated tests: the project has no component test setup).
3. **Before every push of code to `main`:** run the read-only `qa-reviewer` agent on the diff since the last push
   (`git diff <last pushed commit>..HEAD`; the agent runs read-only, not on docs-only changes). Fix real findings with a test each,
   and list what it did not review. Also run `npm run build:static`, because that is what the deploy builds.
4. **Screens are tested by hand** (README.txt section 4), on the PRODUCTION build (`npm run build`, then `npm run start -- -p 3123`;
   stop the server afterwards). Use realistic data: Hebrew and Russian text, quotes, a description starting with `=`, an empty state,
   and for share links a list over 5000 rows. Check phone width (375 px). Browser screenshots were unreliable in the desktop app pane
   (timeouts); use page text and DOM checks if that happens.
5. **After features are merged together** (see `/integrate-parallel-work`): re-run levels 1 to 4, and in the browser check every
   shared hotspot screen (`app/page.tsx`, `components/Header.tsx`, `app/layout.tsx`) with both features, not only the unit tests.
6. **After a push to `main`:** the GitHub Actions run for the newest commit must say Success, and the live site must load without
   failed requests (read-only check in the browser pane; the user does the pushing and the GitHub settings).
7. **Docs:** when a documented feature changes, update `docs/dev/<feature>.md` and `docs/user/<feature>.md` (`/document-feature`
   verifies every name and screen label against the code).
8. **Always end a QA report with what was NOT tested.** Standing gaps today: Safari and Firefox support for the compression API
   behind share links, a screen-reader pass, exported CSV opened in Excel on other regional settings, scanning a QR code with a real
   phone, and any real email or cloud service (all simulated).

## Git
Branch `master` is the baseline (commit `22aafb2`). Best-of-N attempts go on their own branches
(or worktrees) cut from the baseline commit, never on `master`.

Export attempts (local branches, not pushed): `feature-data-export-v1` (one button), `-v1-excel-fix`,
`-v2` (advanced dialog), `-v3` (cloud demo + currency), `-v3-currency-menu` (earlier mid-way v3).
**`main` = the public release line** = V3 (currency + cloud demo) plus the GitHub Pages setup.

## Public release (Firebase Hosting since stage 2; GitHub Pages before)
Owner decision (2026-12-11): host on Firebase Hosting, project `expense-tracker-ed2d4` (`.firebaserc`), deployed
automatically from GitHub. `.github/workflows/firebase-hosting.yml`: checks on every PR into `main`; on push to `main`
it runs `npm run build:static` (`scripts/build-static.mjs`, root path, works on Windows) and
`firebase deploy --only hosting,firestore:rules` with the `FIREBASE_SERVICE_ACCOUNT` secret (a key: GitHub secrets only)
and the six `NEXT_PUBLIC_FIREBASE_*` Actions variables. `firebase.json`: `out/`, `cleanUrls`. Claude never adds
secrets or deploys; Michael does the console and GitHub settings.
Earlier owner decision (2026-10-01): publish V3 only, like ClaudeCodeTipCalculator; the other versions stay local.
- The removed `.github/workflows/deploy.yml` deployed to GitHub Pages on push to `main`.
- `next.config.mjs`: `STATIC_EXPORT=1` -> `output: "export"`, `NEXT_PUBLIC_BASE_PATH=/<repo>` -> `basePath`. Both are
  OFF locally, so `npm run dev` / `npm start` are unchanged. Share links add the base path (`buildShareUrl`).
- Order matters on GitHub (free plan: Pages needs a PUBLIC repo): make the repo public, then Settings > Pages >
  Source = "GitHub Actions", then push `main`, then Settings > Branches > default branch = `main`.
- Audit before going public (done): commits use the GitHub noreply address; no keys, tokens, `.env`, or personal logo;
  the favicon is the owner's panda logo (`app/icon.png`). No LICENSE file yet (owner's choice; without one, all rights are reserved).
- Known harmless noise: under a sub-path Next requests `/<repo>.txt` for the home link prefetch and gets a 404.
Windows: `git` is not on PATH; use GitHub Desktop's bundled `git.exe`.
