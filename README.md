# Tallyfjord

[![Checks](https://github.com/sajalsuhane/tallyfjord/actions/workflows/checks.yml/badge.svg)](https://github.com/sajalsuhane/tallyfjord/actions/workflows/checks.yml)
[![License MIT](https://img.shields.io/badge/license-MIT-086454)](LICENSE)

**A personal net worth tracker that runs on your computer.**

Track what you own and what you owe across currencies. Enter balances, import a spreadsheet or update investment values with online quotes. You can use the tracker offline after installation. No bank connection, cloud account or API key is required.

![First launch with options to enter a balance, track investments or import a CSV](docs/welcome.png)

## Run locally

Install [Node.js](https://nodejs.org/) with full ICU support. Node 24 LTS is recommended. [Download the source ZIP](https://github.com/sajalsuhane/tallyfjord/archive/refs/heads/main.zip) and extract it, or clone the repository.

```sh
git clone https://github.com/sajalsuhane/tallyfjord.git
cd tallyfjord
```

From the project folder, run these commands once.

```sh
npm ci
npm run build
npm start
```

Open [Tallyfjord on this computer](http://127.0.0.1:3000). Stop the server with Ctrl+C. For subsequent sessions run `npm start`. Reinstall and rebuild after updating the source. Contributors can use `npm run dev`.

**Use one private installation per person or household.** Every browser reaching that installation can see and edit the same data. The start commands bind to loopback. Keep this app off public servers and tunnels. It has no login or built-in database encryption. See [Security and privacy](SECURITY.md).

## First five minutes

1. In **Settings**, choose the currency for your dashboard. New accounts default to this currency.
2. Add an account in the currency your bank uses. Record a liability as a positive amount owed. It is subtracted automatically.
3. Add another balance after a change, or use **Update balances** for a monthly check-in. Leaving a field empty preserves the prior amount.
4. For a foreign account, open **Market prices** to fetch exchange rates or enter rates manually in Settings. Missing conversions are flagged. The unconverted accounts are left out of totals until a rate is available.
5. Download a backup before importing a large file or changing versions.

Want to try it first? In an empty installation set the display currency to EUR and import the [sample balances](docs/example-balances.csv). The February total should be €1,140. These are regular entries. Delete the two example accounts when finished.

## Market prices

Open **Market prices → Set up holdings** for an existing asset or select **Track investments** when starting. Search for a security, check its exchange, plan, currency and quote date, then add it. Enter the total units you currently own. Include every position and any cash held in that account before saving. An account with several securities gets one total. Update quantities after trades, contributions or splits.

**Save and refresh prices** updates linked accounts, plus the selected reference rates. Hourly checks are optional and run while the app is open and visible. No background service runs after you close it. Manual price entry pauses updates for that reference category until you reselect it.

| Instrument | How to look it up | Internet request |
| --- | --- | --- |
| Listed shares, ETFs, supported mutual funds and crypto | Tickers like VOO, VTSAX, SHOP.TO, 7203.T or BTC-USD | [Yahoo Finance](https://finance.yahoo.com/) receives a ticker via its unofficial chart interface |
| Gold, silver, platinum and palladium | Choose the metal and enter pure metal weight in grams | [Frankfurter](https://frankfurter.dev/) receives a metal and currency pair |
| Foreign exchange | Select exchange rates during refresh | Frankfurter receives currency pairs |
| Indian mutual funds | Search by public scheme code or name. Check direct vs regular and growth vs distribution | [AMFI](https://www.amfiindia.com/net-asset-value/nav-download) supplies the public NAV list |
| Indian National Pension System | Search the scheme, fund manager and tier | [NPSNAV](https://npsnav.in/nps-api) supplies the public NAV list for personal, non-commercial use |

Quote providers can see the server's IP address. Requests exclude account names, bank credentials, balances, units and folios. Both fund lists are searched locally and cached in memory for five minutes. Never type private identifiers into a ticker field.

A refresh writes a snapshot for today using the latest valid quotes. A same-day manual balance takes priority. If one holding fails its quote check, the account keeps its previous total. The app rejects invalid prices and quotes older than ten days. You can stop tracking prices from the holdings editor and keep your balance history.

Coverage and publication times depend on the market and provider. Some retirement plans, restricted securities, currencies and local funds have no supported quote. Use a manual balance for those accounts. This is a personal record of estimated values. Check the provider terms before redistributing data or using an integration commercially.

## Currencies and history

The currency list comes from the installed Node runtime. Values stay in each account’s currency. Current exchange rates use units per USD, so converting between two non-USD currencies may need two rates. Saving cross-currency holdings will request missing rates. Changing the reporting currency leaves saved balances alone. Charts translate earlier balances using the latest saved rates and carry the last known balance forward.

For metal holdings in your chosen currency use **Precious metal** in the holdings editor. The separate **Gold weight** mode supports existing accounts that use a shared INR price per gram. An online refresh uses a pure 24K reference price. Manual changes to shared gold prices or weights recalculate those accounts’ history. The setting is shared across all such accounts.

## CSV and backups

Import a CSV with `date,account,balance` and optional `type,currency` columns. Prefer ISO dates like 2026-03-31. Select the day-first option for ambiguous slash dates. Use a dot for fractional quantities when a single comma might be read as a thousands separator. Check the preview, skipped rows and currency before importing. Matching names and dates replace previous balances. Use distinct names for different accounts.

**Settings → Download backup** creates a complete SQLite snapshot including current holdings, rates, account metadata and history. CSV export contains balance history only. Keep both private. The default file is `data/networth.db`. To change its location, set the `NETWORTH_DB` environment variable before starting.

To restore, stop the server, keep the original database and any matching `-wal` and `-shm` files together in a safe place, then start with a fresh path pointing to the downloaded snapshot. For example, use one of these commands after placing the backup outside the repository.

```sh
NETWORTH_DB="$HOME/Backups/networth.db" npm start
```

```powershell
$env:NETWORTH_DB = "$HOME/Backups/networth.db"
npm start
```

Verify the account count and a recent balance. Keep using the same path for subsequent sessions.

## Migrating from financial_tracker

The optional CLI reads an older database and previews its values locally. Start the new app once to create the schema, then stop it. Preview output contains personal information. Remove the dry-run flag only when ready to import. The importer backs up the target first and matches names and dates.

```sh
node scripts/import-financial-tracker.mjs /path/to/finance.db --target data/networth.db --dry-run
```

When editing a matching imported INR fund, the app looks for a local unit suggestion in `FINANCIAL_TRACKER_DB` or the sibling file `../financial_tracker/data/finance.db`. This lookup is read-only. Confirm the public scheme and current units before saving. Do not upload either database.

## Contributing

See the [roadmap](docs/roadmap.md), [design notes](docs/design.md) and [contributor guide](CONTRIBUTING.md). Use invented examples in issues and pull requests. Keep personal statements, accounts and backups private.

## License

Tallyfjord is available under the [MIT License](LICENSE). The license covers the software. Third-party dependencies and market data remain subject to their own terms. See [third-party notices](THIRD_PARTY_NOTICES.md).
