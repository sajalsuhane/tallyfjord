# Security and privacy

Tallyfjord runs on a personal computer. One server process uses one SQLite database. Anyone who can reach the local app can read the same household's records and change them. The app has no user login or database encryption of its own.

## Keep the data private

- Use the supplied start command and the loopback address `127.0.0.1`. Keep the app off public hosts, port forwards, tunnels and shared networks.
- On shared computers, use separate operating system accounts and private data folders. Give each household a separate database. Closing a browser tab leaves the server running. Stop the process when finished.
- Treat the SQLite database, its journal files, exports, backups, logs and terminal output as private. Use device encryption and keep backups in protected storage outside the repository.
- Manual balances and manual rates work without price requests. If you enable online quotes, providers can observe requests from your IP address and may infer interests from tickers or currency pairs. See the [feed summary](README.md#market-prices).
- Open only trusted imports. Review mapped columns, amounts and dates before saving. Treat spreadsheets from other people as untrusted files.

## Report a security issue

Use the repository's **Security → Report a vulnerability** option if available. Otherwise ask the maintainer for a private contact method without describing the issue publicly.

Include the affected version, platform, impact and steps to reproduce using invented data. Keep credentials, personal paths, financial records and real database files out of the report. Avoid public issues or pull requests containing vulnerability details until a fix has been coordinated.
