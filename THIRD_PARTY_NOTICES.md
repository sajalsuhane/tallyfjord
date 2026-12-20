# Third-party notices

Tallyfjord is an independent project. It has no affiliation with a bank, broker or market data provider.

- The optional migration utility adapts valuation logic from Financial Tracker. See [Financial Tracker’s MIT notice](docs/licenses/financial-tracker.txt).
- The account import identifiers used in early releases were informed by the [monarchmoney community client](https://github.com/hammem/monarchmoney). See its [license notice](docs/licenses/monarchmoney.txt).
- Package dependencies are installed separately with npm and retain their own licenses. The dependency versions are recorded in [package-lock.json](package-lock.json).

## Optional data sources

The source distribution contains no market dataset. A local user can request quotes from the [providers listed in the README](README.md#market-prices). Use of these services and their data is separate from the software license. Review each provider’s terms for your intended use, particularly before redistribution, commercial use or running a shared service. [NPSNAV](https://npsnav.in/nps-api) describes its dataset as personal and non-commercial. The Yahoo Finance interface is unofficial and may change. Manual accounts and manual exchange rates work without these providers.
