# Contributing to Tallyfjord

Use invented accounts, balances and provider responses. [The sample CSV](docs/example-balances.csv) is safe to share. Keep personal data, screenshots of real accounts and keys out of issues, tests and commits. See [Security](SECURITY.md) for private reports.

## Work locally

Use Node.js 24 and run `npm ci` from the project directory. Select a separate test database before running the app, even if you only plan to change the layout.

On macOS or Linux

```sh
export NETWORTH_DB="$PWD/data/development.db"
npm run dev
```

In PowerShell

```powershell
$env:NETWORTH_DB = "$PWD/data/development.db"
npm run dev
```

Open [the local app](http://127.0.0.1:3000). Choose EUR as the reporting currency and import the sample. The two February balances should produce €1,140 in net worth. Stop the development server before building in the same directory.

## Before requesting review

```sh
npm run lint
npm test
npm run build
git diff --check
git diff --cached --check
git ls-files --cached --ignored --exclude-standard
```

The last command should print nothing. Inspect both the staged diff and commit identity locally. Ignore rules cannot remove information from earlier commits.

Describe what changed, how to reproduce it and which checks you ran. Include a regression test for any calculation, parser or migration change. Use a disposable database for schema tests. Simulate provider responses and network outages in automated tests so they work without credentials or a live quote.

For interface changes, try a narrow screen, keyboard navigation, light and dark themes, long account names and a currency that uses zero or three decimal places. See the [design notes](docs/design.md) for the behavior people rely on.
