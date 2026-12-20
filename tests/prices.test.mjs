import assert from "node:assert/strict";
import { test, beforeEach, afterEach } from "node:test";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

process.env.NETWORTH_DB = ":memory:";
const load = createJiti(import.meta.url, { alias: { "server-only": fileURLToPath(import.meta.resolve("server-only")) } });
const { db, saveFxRate } = load("../src/lib/db.ts");
const { saveHoldings, unlinkHoldings, positionsFor, refreshMarket } = load("../src/lib/prices.ts");
const { getQuote, parseAmfi, searchFunds } = load("../src/lib/quoteFeeds.ts");
const { getAccount, getBalanceHistory } = load("../src/lib/queries.ts");
const { todayISO, parseAmount } = load("../src/lib/format.ts");
const original = globalThis.fetch;
const date = new Date().toISOString().slice(0, 10);
const dayFirst = date.split("-").reverse().join("-");
const ticker = { source: "ticker", symbol: "FUND", units: 2 };
const cash = { source: "cash", symbol: "USD", units: 5 };
const manual = { gold: false, fx: false, automatic: false };
function quote(symbol, regularMarketPrice, currency = "USD") {
  return Response.json({ chart: { result: [{ meta: {
    symbol, regularMarketPrice, currency, instrumentType: "ETF", exchangeTimezoneName: "UTC",
    regularMarketTime: Math.floor(Date.now() / 1000),
  } }] } });
}
function account(id, currency = "USD", tracking = "value") {
  db.prepare("INSERT INTO accounts (id, name, type, subtype, currency, tracking) VALUES (?, ?, 'brokerage', 'brokerage', ?, ?)").run(id, "Account " + id, currency, tracking);
}
beforeEach(() => {
  db.exec("DELETE FROM accounts; DELETE FROM settings; DELETE FROM fx_rates; DELETE FROM gold_prices;");
  globalThis.fetch = async () => { throw new Error("Unexpected request"); };
});
afterEach(() => { globalThis.fetch = original; });

test("market tracking is opt-in, preserves earlier entries and prefers today's manual amount", async () => {
  account(1);
  db.prepare("INSERT INTO balances (account_id,date,amount) VALUES (1,'2020-01-01',18),(1,?,88)").run(todayISO());
  let calls = 0;
  globalThis.fetch = async () => { calls++; return quote("FUND", 100); };
  assert.equal(await refreshMarket(), null);
  assert.equal(calls, 0);
  assert.equal(await saveHoldings(1, [ticker, cash]), false);
  assert.equal(getAccount(1).balance, 88);
  assert.equal(positionsFor(1).length, 2);
  assert.equal(Object.getPrototypeOf(positionsFor(1)[0]), Object.prototype);
  const report = await refreshMarket(manual);
  assert.match(report.warnings[0], /manual/);
  unlinkHoldings(1);
  assert.equal(getAccount(1).tracking, "value");
  assert.equal(positionsFor(1).length, 0);
  assert.deepEqual(getBalanceHistory(1).map((p) => p.amount), [18, 88]);
});

test("refresh deduplicates symbols, replaces daily snapshots and skips an incomplete portfolio", async () => {
  account(1);
  account(2);
  globalThis.fetch = async (url) => quote(url.includes("FAIL") ? "FAIL" : "FUND", 50);
  await saveHoldings(1, [ticker, cash, { ...ticker, symbol: "FAIL" }]);
  await saveHoldings(2, [ticker]);
  let calls = 0;
  globalThis.fetch = async (url) => {
    calls++;
    if (url.includes("FAIL")) return new Response("", { status: 429 });
    return quote("FUND", 75);
  };
  const result = await refreshMarket({ ...manual, automatic: true });
  assert.equal(calls, 2);
  assert.equal(result.updated, 1);
  assert.match(result.warnings[0], /FAIL.*429/);
  assert.equal(getAccount(1).balance, 205);
  assert.equal(positionsFor(1)[0].price, 50);
  assert.equal(getAccount(2).balance, 150);
  assert.equal(getBalanceHistory(2).length, 1);
  assert.equal(await refreshMarket(), null);
  assert.equal(calls, 2);
});

test("validates symbols, price, age, currency and quantities before writing", async () => {
  account(1);
  for (const item of [{ ...ticker, units: -1 }, { ...ticker, symbol: "../escape" }, { ...ticker, units: NaN }]) {
    await assert.rejects(saveHoldings(1, [item]), /quantity/);
  }
  await assert.rejects(saveHoldings(1, [ticker, ticker]), /duplicate/);
  for (const invalid of [quote("BAD", 40), quote("FUND", 0), quote("FUND", -1), quote("FUND", 43, "ZZZ")]) {
    globalThis.fetch = async () => invalid;
    await assert.rejects(saveHoldings(1, [ticker]));
  }
  globalThis.fetch = async () => Response.json({ base: "XAU", quote: "USD", rate: 99, date: "2001-01-01" });
  await assert.rejects(getQuote({ source: "metal", symbol: "XAU" }, "USD"), /too old/);
  assert.equal(getAccount(1).tracking, "value");
  assert.equal(getAccount(1).balance, null);
  assert.equal(parseAmount("0,125"), 0.125);
});

test("supports both AMFI layouts and searches public lists locally without sending the search", async () => {
  const list = `123456;-;-;Sample Equity;Direct;Growth;12.1234;${dayFirst}\r\n123457;-;-;Another;34.5;13-Oct-2025`;
  const parsed = parseAmfi(list);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[1].date, "2025-10-13");
  const requests = [];
  globalThis.fetch = async (url) => {
    requests.push(url);
    if (url.includes("amfiindia")) return new Response(list);
    return Response.json({ data: [{ "Scheme Code": "SM001002", "Scheme Name": "Pension E Tier I", NAV: "5.333", "Last Updated": dayFirst }] });
  };
  const [mf] = await searchFunds("mf", "Sample growth direct");
  const [nps] = await searchFunds("nps", "E Tier I");
  assert.equal(mf.price, 12.1234);
  assert.equal(nps.date, date);
  assert.equal(nps.price, 5.333);
  account(1, "INR");
  await saveHoldings(1, [{ ...mf, units: 2 }, { ...nps, units: 5 }]);
  assert.equal(getAccount(1).balance, 50.91);
  assert.deepEqual(requests, ["https://portal.amfiindia.com/spages/NAVAll.txt", "https://npsnav.in/api/latest"]);
});

test("normalizes pence, converts across currencies, and retains the prior amount on an FX failure", async () => {
  account(1, "EUR");
  saveFxRate("EUR", 0.9);
  globalThis.fetch = async (url) => url.includes("frankfurter")
    ? Response.json({ base: "USD", quote: "GBP", rate: 0.75, date })
    : quote("FUND", 2000, "GBp");
  await saveHoldings(1, [ticker]);
  assert.equal(getAccount(1).balance, 48);
  globalThis.fetch = async (url) => url.includes("frankfurter") ? new Response("", { status: 500 }) : quote("FUND", 900, "GBp");
  await refreshMarket({ ...manual, fx: true });
  assert.equal(getAccount(1).balance, 48);
});

test("gold uses grams, a dated reference price and the current FX rate without rewriting past balances", async () => {
  account(1, "USD", "gold_grams");
  db.exec("INSERT INTO holdings VALUES (1, '2020-01-01', 2); INSERT INTO balances (account_id,date,amount) VALUES (1,'2020-01-01',11)");
  globalThis.fetch = async (url) => {
    const base = url.includes("XAU") ? "XAU" : "USD";
    return Response.json({ base, quote: "INR", rate: base === "USD" ? 80 : 31.1034768 * 8000, date });
  };
  await refreshMarket({ ...manual, fx: true, gold: true });
  assert.deepEqual(getBalanceHistory(1).map((p) => p.amount), [11, 200]);
  db.prepare("UPDATE gold_prices SET origin='manual', inr_per_gram=123 WHERE date=?").run(todayISO());
  const result = await refreshMarket({ ...manual, gold: true });
  assert.match(result.warnings[0], /manual/);
  assert.equal(db.prepare("SELECT inr_per_gram FROM gold_prices").get().inr_per_gram, 123);
});
