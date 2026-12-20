# Designing a local net worth tracker

The dashboard answers three questions at a glance. What do I own, what do I owe and how has the difference changed? A person should be able to explain each number by following it back to an account and a dated balance.

## First session

Choose a reporting currency, then add one balance or import a CSV. A bank login, a market data key and a network connection should all be optional for manual tracking after installation. Keep personal names, stock symbols and amounts out of the empty state. Use the [synthetic example](example-balances.csv) for demonstrations.

## Monthly check-in

Prefer the account's native currency for editing. Show the reporting currency on totals, charts and breakdowns. Keep assets and liabilities distinct in text as well as colour. An excluded account remains accessible for editing. Blank bulk-update fields leave balances untouched.

For market tracking, let people review the exact security, currency, unit price and quotation date before relying on an estimate. Keep saved balances visible during an outage. A stale quote, a missing rate and a genuine zero must be distinguishable.

## International use

Keep a general account category available for financial products outside the initial examples. Treat the reporting currency, date format and language as separate preferences when adding localisation. Avoid assuming that a country identifies the user's broker, exchange or account currency.

Use long names, negative net worth, absent history and three-decimal currencies in layout reviews. On small screens, preserve readable balances, access to navigation and keyboard focus. Provide the same information outside any chart that relies on hover.

## Compatibility

Early versions used identifiers informed by the [community Monarch Money client](https://github.com/hammem/monarchmoney) and its account-type fixture. Keep compatibility with stored account IDs and imported data when simplifying categories. Tallyfjord is an independent project. It does not connect to a Monarch account.
