import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

// Respect Node's react-server condition when jiti resolves server-only.
const load = createJiti(import.meta.url, {
  moduleCache: false,
  alias: { "server-only": fileURLToPath(import.meta.resolve("server-only")) },
});
const { isCurrency, formatMoneyCents, roundMoney, parseAmount, parseDate } = load("../src/lib/format.ts");

function close() {
  globalThis.__networthDb?.close();
  delete globalThis.__networthDb;
}

function open(file = ":memory:") {
  process.env.NETWORTH_DB = file;
  return load("../src/lib/db.ts");
}

test.afterEach(close);

test("importing database helpers does not open SQLite until the first query", () => {
  const fx = open();
  assert.equal(globalThis.__networthDb, undefined);
  assert.equal(fx.getReportingCurrency(), "USD");
  assert.ok(globalThis.__networthDb instanceof DatabaseSync);
});

test("parses decimal commas, grouped amounts and non-Latin digits", () => {
  for (const [value, expected] of [
    ["$1,234.56", 1234.56], ["1,234", 1234], ["₹13,38,359.09", 1338359.09],
    ["1.234,56 €", 1234.56], ["−1 234,56", -1234.56], ["1’234.56", 1234.56],
    ["(£123.45)", -123.45], ["١٬٢٣٤٫٥٦", 1234.56], ["۱۲۳۴٫۵۶", 1234.56],
  ]) assert.equal(parseAmount(value), expected, value);
  for (const value of ["", "N/A", "1,2,3", "1.2.3", "9".repeat(400)]) assert.equal(parseAmount(value), null);
});

test("calendar dates round-trip without rollover or changing ambiguous US imports", () => {
  for (const value of ["2024-02-29", "29-02-2024", "29.02.2024", "29/02/2024", "2/29/24"]) {
    assert.equal(parseDate(value), "2024-02-29");
  }
  assert.equal(parseDate("1/2/2025"), "2025-01-02");
  assert.equal(parseDate("2025-02-29"), null);
  assert.equal(parseDate("31.04.2024"), null);
});

test("currency validation and rounding respect zero and three minor digits", () => {
  for (const code of ["KES", "JPY", "CHF", "KWD", "BRL", "ZAR", "NZD"]) assert.ok(isCurrency(code));
  for (const code of ["ZZZ", "usd", "toString", null]) assert.equal(isCurrency(code), false);
  assert.equal(roundMoney(3.6789, "JPY"), 4);
  assert.equal(roundMoney(3.6789, "KWD"), 3.679);
  assert.equal(roundMoney(3.6789, "USD"), 3.68);
  assert.match(formatMoneyCents(3.6789, "KWD"), /3\.679/);
  assert.doesNotMatch(formatMoneyCents(3.6789, "JPY"), /\./);
});

test("existing SQLite files migrate idempotently and preserve undated INR and manual entries", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "networth-fx-"));
  t.after(() => {
    close();
    rmSync(dir, { recursive: true, force: true });
  });
  const file = join(dir, "legacy.db");
  const old = new DatabaseSync(file);
  old.exec(`
    CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT, type TEXT, subtype TEXT, institution TEXT,
      include_in_net_worth INTEGER, currency TEXT, tracking TEXT);
    CREATE TABLE balances (account_id INTEGER, date TEXT, amount REAL, PRIMARY KEY(account_id, date));
    CREATE TABLE gold_prices (date TEXT PRIMARY KEY, inr_per_gram REAL);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
    INSERT INTO accounts VALUES (1, 'Savings', 'depository', 'savings', NULL, 1, 'INR', 'value');
    INSERT INTO balances VALUES (1, '2025-01-01', 800);
    INSERT INTO gold_prices VALUES ('2025-01-01', 100);
    INSERT INTO settings VALUES ('usd_to_inr', '80');
  `);
  old.close();
  const first = open(file);
  assert.equal(first.getReportingCurrency(), "USD");
  assert.equal(first.fxRateMap().get("INR"), 80);
  assert.equal(load("../src/lib/queries.ts").getAccount(1).convertedBalance, 10);
  for (const table of ["balances", "gold_prices"]) {
    assert.equal(first.db.prepare(`SELECT origin FROM ${table}`).get().origin, "manual");
  }
  first.saveFxRate("INR", 100, "market", "2025-01-02");
  first.setReportingCurrency("INR");
  close();
  const second = open(file);
  assert.equal(second.getReportingCurrency(), "INR");
  assert.equal(second.fxRateMap().get("INR"), 100);
  assert.equal(second.listFxRates().length, 1);
  assert.equal(load("../src/lib/queries.ts").getAccount(1).balance, 800);
});

test("USD pivot rates support cross conversion and protect recent manual overrides", () => {
  const fx = open();
  assert.deepEqual([...fx.fxRateMap()], [["USD", 1]]);
  assert.equal(fx.exchangeRate("EUR", "EUR"), 1);
  assert.equal(fx.exchangeRate("USD", "EUR"), null);
  assert.throws(() => fx.setReportingCurrency("ZZZ"));
  for (const rate of [0, -1, NaN, Infinity]) assert.throws(() => fx.saveFxRate("EUR", rate));
  assert.throws(() => fx.saveFxRate("USD", 2));
  assert.throws(() => fx.saveFxRate("CAD", 1, "manual", "2025-02-29"));
  assert.ok(fx.saveFxRate("EUR", 0.8, "manual", "2025-01-02"));
  assert.ok(fx.saveFxRate("JPY", 160, "market", "2025-01-02"));
  assert.equal(fx.saveFxRate("EUR", 0.9, "market", "2025-01-02"), false);
  assert.equal(fx.saveFxRate("JPY", 150, "market", "2025-01-01"), false);
  assert.equal(fx.exchangeRate("EUR", "JPY"), 200);
  assert.equal(fx.exchangeRate("JPY", "EUR"), 0.005);
  assert.ok(fx.saveFxRate("EUR", 0.9, "market", "2025-01-03"));
  assert.equal(fx.fxRateMap().get("EUR"), 0.9);
});

test("local-only accounts work offline, and totals and charts use the same available rates", () => {
  const fx = open();
  const q = load("../src/lib/queries.ts");
  fx.setReportingCurrency("EUR");
  fx.db.exec(`
    INSERT INTO accounts (id, name, type, subtype, currency) VALUES (1, 'Cash', 'depository', 'checking', 'EUR');
    INSERT INTO balances (account_id, date, amount) VALUES (1, '2025-01-01', 100), (1, '2025-01-02', 150);
  `);
  assert.deepEqual(fx.missingCurrencies(), []);
  assert.equal(q.getSeries("ALL").at(-1).value, 150);
  fx.db.exec(`
    INSERT INTO accounts (id, name, type, subtype, currency, include_in_net_worth)
    VALUES (2, 'Debt', 'credit', 'credit_card', 'JPY', 1), (3, 'Excluded', 'depository', 'cash', 'CAD', 0);
    INSERT INTO balances (account_id, date, amount) VALUES (2, '2025-01-01', 2000), (3, '2025-01-01', 9999);
  `);
  assert.deepEqual(fx.neededCurrencies(), ["CAD", "EUR", "JPY"]);
  assert.deepEqual(fx.missingCurrencies(true), ["EUR", "JPY"]);
  assert.equal(q.getAccount(2).convertedBalance, null);
  assert.equal(q.getSeries("ALL").at(-1).value, 150);
  fx.saveFxRate("EUR", 0.8);
  fx.saveFxRate("JPY", 160);
  assert.deepEqual(fx.missingCurrencies(), ["CAD"]);
  assert.deepEqual(fx.missingCurrencies(true), []);
  assert.equal(q.getSeries("ALL", "liability").at(-1).value, 10);
  assert.equal(q.getSeries("ALL")[0].value, 90);
  assert.equal(q.getSeries("ALL").at(-1).value, 140);
  assert.deepEqual(q.totals(q.summarizeByType(q.listAccounts("ALL"))), {
    assets: 150, liabilities: 10, netWorth: 140, startNetWorth: 90,
  });
  fx.setReportingCurrency("JPY");
  assert.equal(q.getSeries("ALL").at(-1).value, 28000);
  assert.equal(q.getAccount(1).balance, 150);
});

test("gold and market positions request their quote currencies and missing rates preserve gold history", () => {
  const fx = open();
  const { revalueGoldAccount } = load("../src/lib/gold.ts");
  const { getAccount } = load("../src/lib/queries.ts");
  fx.setReportingCurrency("JPY");
  fx.db.exec(`
    INSERT INTO accounts (id, name, type, subtype, currency, tracking) VALUES
      (1, 'Gold', 'valuables', 'other', 'JPY', 'gold_grams'),
      (2, 'Investment', 'brokerage', 'brokerage', 'JPY', 'market');
    INSERT INTO balances (account_id, date, amount) VALUES (1, '2025-01-01', 123);
    INSERT INTO gold_prices (date, inr_per_gram) VALUES ('2025-01-01', 80);
    INSERT INTO holdings VALUES (1, '2025-01-01', 2);
    INSERT INTO market_positions VALUES (2, 'ticker', 'XYZ', 3, 'Example', 1, 'CAD', '2025-01-01');
  `);
  assert.deepEqual(fx.neededCurrencies(), ["CAD", "INR", "JPY"]);
  assert.deepEqual(fx.missingCurrencies(), ["CAD", "INR", "JPY"]);
  revalueGoldAccount(1);
  assert.equal(getAccount(1).balance, 123);
  fx.saveFxRate("INR", 80);
  fx.saveFxRate("JPY", 160);
  revalueGoldAccount(1);
  assert.equal(getAccount(1).balance, 320);
  assert.deepEqual(fx.missingCurrencies(), ["CAD"]);
});
