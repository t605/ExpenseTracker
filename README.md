# Expense Tracker

A personal expense tracker. Sign in with Google and your expenses are kept in your own private space in
Firebase, on any device. Add expenses, see where the money goes,
filter and search, and export your data.

Built with Next.js 14 (App Router), TypeScript and Tailwind CSS as a project for the Vanderbilt course
"Claude Code: Software Engineering with Generative AI Agents".

**Live site:** `https://expense-tracker-ed2d4.web.app` (Firebase Hosting, available after the first deploy from `main`)

## Where your data is kept

- **Signed in with Google** (when the site is connected to Firebase): your expenses are saved in Firestore
  (region `me-west1`, Tel Aviv) under your own account. The access rules (`firestore.rules`) let each person
  read and change only their own expenses; nobody else, including other signed-in users, can see them.
- **Without Firebase settings** (for example a fresh copy on your computer): there is no sign-in and the
  expenses stay in this browser (`localStorage`), as before.

Expenses kept in a browser are not moved to the cloud when you sign in. The display currency and the
exchange rates are kept in the browser. The rate request sends nothing about you.

## What it does

- **Dashboard**: totals, this month versus last month, spending by category, the last six months.
- **Expenses**: add, edit, delete; search; filter by category and dates; sort; export the visible rows to CSV.
- **Backup (JSON)**: on the Expenses page, Export JSON saves every expense exactly as entered (amount and currency);
  Import JSON adds the expenses from such a file. A damaged or foreign file is refused as a whole with a clear message,
  and a backup can be imported only once: if its expenses are already in the list, the app says so and adds nothing.
- **Currency**: each expense is saved in the currency you enter it in (shekel, dollar or euro). The choice at the
  top shows every amount in one currency, converted at the day's rate from [Frankfurter](https://frankfurter.dev)
  (downloaded at most once a day and kept in the browser). The rate date is shown under the header. Converted
  amounts are never saved, so switching back and forth always returns the amounts you entered. If the rates
  cannot be downloaded, the last ones are used; with none at all, amounts stay in their own currency and those
  in another currency are left out of totals.
- **Export & Share (a demo)**: report templates (Tax report, Monthly summary, Category analysis, Full data),
  schedules, history with file fingerprints, and share links with QR codes.

### About the "Export & Share" page

Only part of it is real, and the page says so:

| Real | Simulated (demo only) |
| --- | --- |
| Download to your device, email through your own mail program, Google Drive upload, Google Sheets, OneDrive and Dropbox uploads, the report numbers, SHA-256 fingerprints, share links, QR codes | Nothing: since stage 4f every destination is real |

Share links work without a server: the report is packed into the part of the link after `#`, which browsers
never send over the network. This means anyone who has the link can read the report, a link cannot be recalled,
and the expiry date is checked only by the page that opens the link. Schedules run while the app is open and
catch up when you open it again; a web page cannot run in the background.

**Google Drive (real, stage 4b).** Connecting opens Google's own window, for the Google account you signed in with.
The app asks only for the `drive.file` permission: it can see and change only the files and folders it creates
(by default the folder `Expense Tracker`), never the rest of your Drive. The access lasts about an hour and is kept
in memory only, so Google asks again after a reload or an hour; a scheduled export to Drive fails with a clear
message when the access has expired. Setup (once, in the Google Cloud console of the Firebase project): turn on the
Google Drive API, and add the `.../auth/drive.file` scope to the OAuth consent screen (Data access).

**Google Sheets (real, stage 4c).** Each export creates a new Google spreadsheet with the report: a bold, frozen
header row, amounts as real numbers (so the sheet can add them up) and a bold totals row. Text is always written
as plain text, never as a formula. The spreadsheet is then moved into the folder set under Connections (by default
`Expense Tracker`; `My Drive` leaves it at the top of your Drive). It uses the same Google access and the same
`drive.file` permission as Google Drive, so the app still sees only the files it creates. Extra setup: turn on the
Google Sheets API in the same Google Cloud project.

**OneDrive (real, stage 4d).** "Connect" opens Microsoft's own sign-in window, where you can pick any Microsoft
account (personal or work). The app asks only for `Files.ReadWrite.AppFolder` and `User.Read`: it gets one folder of
its own, `Apps/Expense Tracker` in your OneDrive, and cannot see anything outside it. The folder set under
Connections (by default `Reports`) is created inside that app folder. The sign-in uses the standard PKCE flow for web
apps, so there is no server and no secret; the access token lasts about an hour and is kept in memory only. Setup:
register an app in Microsoft Entra (account types: any organizational directory and personal Microsoft accounts;
platform "Single-page application" with the redirect addresses `https://<your site>/oauth-callback` and
`http://localhost:3000/oauth-callback`; API permissions `Files.ReadWrite.AppFolder` and `User.Read`), then put its
"Application (client) ID" in `NEXT_PUBLIC_MS_CLIENT_ID` (`.env.local`, and a repository variable for the deploy).

**Dropbox (real, stage 4e).** Works the same way as OneDrive: Dropbox's own window, the PKCE flow with no server and
no secret, a short-lived token kept in memory only. The Dropbox app is an "App folder" app, so files go to
`Apps/<app name>` in your Dropbox (the folder under Connections, `Reports` by default, is created inside it) and the
app cannot see anything else. Setup: create an app in the Dropbox App Console (Scoped access, App folder), turn on
the permissions `files.content.write` and `account_info.read`, add the redirect addresses
`https://<your site>/oauth-callback` and `http://localhost:3000/oauth-callback`, then put its "App key" in
`NEXT_PUBLIC_DROPBOX_APP_KEY`. The app secret is never used. While the Dropbox app is in development mode, only the
first 500 accounts can connect; that is plenty for personal use.

**Email (real, stage 4f).** There is no server, so the app does not send email itself. "Open email" saves the CSV to
your Downloads folder and opens a ready email in your own mail program (a `mailto:` link with the address, the
subject and a short text). A `mailto:` link cannot carry a file, so you attach the CSV and press Send there. Because
it needs a click, email is no longer offered for schedules; an email schedule saved earlier still works with
"Run now", and an automatic run is recorded as failed with the reason. If nothing opens, your computer has no
default mail program set up.

## Run it on your computer

```
npm install
npm run dev
```

Open http://localhost:3000 (add `-- -p 3123` to use another port).

Without Firebase settings the app keeps expenses in the browser. To use Firebase:

- **Your real project:** copy `.env.example` to `.env.local` and fill in the web app settings from the
  Firebase console (Project settings > General > Your apps). `.env.local` is never committed.
- **Emulators (no real project, nothing leaves your computer):** needs Java. Run `npm run emulators` in one
  terminal; put `NEXT_PUBLIC_FIREBASE_EMULATORS=1` in `.env.local` and run `npm run dev` in another. The
  Google sign-in window is a fake one where you pick or create a test account. The emulator screen with the
  saved data is at http://127.0.0.1:4000.

Restart `npm run dev` after changing `.env.local`.

Checks used before every commit:

```
npm run test
npm run typecheck
npm run lint
npm run build
```

## How it is published

The site is hosted on Firebase Hosting (project `expense-tracker-ed2d4`, address
`https://expense-tracker-ed2d4.web.app`). `.github/workflows/firebase-hosting.yml` runs the checks on every pull
request into `main`; on every push to `main` (a merged pull request) it also builds the static site
(`npm run build:static`, files in `out/`) and deploys it together with the Firestore rules (`firestore.rules`).
It needs, in the repository settings (Settings > Secrets and variables > Actions):

- **Variables:** the six Firebase web settings, with the same names as in `.env.example` (public values).
- **Secret:** `FIREBASE_SERVICE_ACCOUNT`, the service account key (JSON) that lets GitHub deploy. It is a key:
  it stays only in GitHub secrets, never in the code or in a message.

The site was published on GitHub Pages before stage 2; that workflow was removed.

## Design decisions

- Money is stored as whole cents and parsed from text, never as floating-point numbers.
- Dates are `YYYY-MM-DD` strings in local time, never parsed through UTC.
- No chart library: the charts are plain SVG and CSS.
- Fonts are the system stack, so the build needs no network.
- Next.js 14 is pinned on purpose (the course assignment specifies it).
- CSV cells that start with `=`, `+`, `-` or `@` get a leading apostrophe so a spreadsheet cannot run them as formulas.
- One extra dependency, `qrcode-generator`, for real QR codes.

`README.txt` holds the manual test checklist.

## License

MIT, see [LICENSE](LICENSE).
