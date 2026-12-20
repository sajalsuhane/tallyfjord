# Tallyfjord roadmap

## Outcome

A first-time user can download a clean source archive, run an isolated tracker locally, enter a balance in a familiar currency, understand the total and recover the data from a backup. Internet pricing is optional. The public release distributes software. Each person keeps their own database.

## Implemented in this version

| Earlier problem | Change | Acceptance check |
| --- | --- | --- |
| A blank tracker gave little guidance | Illustrated first-run choices and separate paths for manual balances, holdings and CSV | Start with an empty database and complete each path |
| Currency assumptions limited use outside the US and India | Reporting currency, account currency, current exchange rates, regional number entry and an explicit missing-rate warning | Test one-currency use offline and a mixed portfolio with assets and liabilities |
| Portfolio balances went stale | Reviewable quotes, multi-holding accounts, manual override protection and optional checks while open | Simulate an outage, a wrong symbol and a stale quote. The last complete valuation must survive |
| Editing and viewing on phones was awkward | Responsive navigation, visible keyboard focus, local system fonts and a dark theme | Check long names, large amounts and navigation at 375 pixels |
| Export could not recover settings or holdings | Standalone SQLite download alongside CSV | Open the backup separately, run an integrity check and verify balances and positions |
| A development server and personal files could be exposed | Loopback binding, host and origin checks, ignored private files, a synthetic example and CI checks | Confirm an empty installation has no accounts. Inspect the source archive for private material |

## Next improvements

| Priority | Work | Definition of done |
| --- | --- | --- |
| First | Cross-platform releases | Verify a clean install, offline use and backup recovery on macOS, Linux and Windows with Node 24 |
| First | Easier installation and updates | Tested launchers work without a development environment. An upgrade creates a backup and offers rollback |
| First | Safer imports and recovery | A restore preview checks the schema and shows counts. CSV preview flags duplicate rows and ambiguous decimal formats |
| Next | Broader international coverage | Add independent language, number and date preferences, right-to-left layouts, and native-speaker reviews. Maintain a tested feed coverage list by exchange |
| Next | Clearer history | Add dated FX rates and dated quantities with a clear choice between historical and current-rate reporting |
| Next | Optional private storage | Design encryption and recovery with a documented threat model and independent review. Preserve the offline workflow |

## Known boundaries

The current interface is in English. Currency choices depend on runtime ICU data. Access to a supported currency does not guarantee a quote for a particular security or fund. Market prices can be delayed. This release has one household database per local server, no authentication and no built-in encryption. Shared hosting and bank credential collection are outside the release scope.
