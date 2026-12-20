import "server-only";
import { db, exchangeRate, neededCurrencies, saveFxRate, transaction, fxRateMap } from "./db";
import { groupOf } from "./accountTypes";
import { roundMoney, todayISO } from "./format";
import { latestGoldPrice, latestHolding } from "./gold";
import { type Instrument, type Position, type PriceOptions, type Quote, positionTotal, validInstrument } from "./market";
import { getAccount, listAccounts, type Account } from "./queries";
import { getQuote, QuoteError, quoteError, referenceRate } from "./quoteFeeds";

type Report = { checked: number; updated: number; warnings: string[] };

function setting<T>(key: string, fallback: T): T {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? JSON.parse(String(row.value)) : fallback;
}

function setSetting(key: string, value: unknown) {
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(key, JSON.stringify(value));
}

export function priceOptions(): PriceOptions {
  return setting("price_options", { gold: !!db.prepare("SELECT 1 FROM accounts WHERE tracking = 'gold_grams'").get(), fx: true, automatic: false });
}

export function priceStatus() {
  return {
    report: setting<Report | null>("price_report", null),
    goldDate: setting<string | null>("gold_quote_date", null),
  };
}

// Editing a reference manually also takes it out of subsequent automatic runs.
export function markManualPrice(key: "gold" | "fx") {
  setSetting("price_options", { ...priceOptions(), [key]: false });
  if (key === "gold") setSetting("gold_quote_date", null);
}

export function positionsFor(id: number): Position[] {
  const rows = db.prepare(
    `SELECT source, symbol, units, name, price, currency, quote_date AS date
     FROM market_positions WHERE account_id = ? ORDER BY rowid`,
  ).all(id) as Position[];
  // node:sqlite rows have null prototypes. React expects plain objects at client boundaries.
  return rows.map((row) => ({ ...row }));
}

function marketBalance(id: number, amount: number) {
  if (!Number.isFinite(amount) || amount < 0) throw new QuoteError("Invalid account valuation.");
  const { changes } = db.prepare(
    `INSERT INTO balances (account_id, date, amount, origin) VALUES (?, ?, ?, 'market')
     ON CONFLICT(account_id, date) DO UPDATE SET amount = excluded.amount WHERE balances.origin = 'market'`,
  ).run(id, todayISO(), amount);
  return changes > 0;
}

function storePositions(account: Account, positions: Position[]) {
  const amount = positionTotal(positions, account.currency, Object.fromEntries(fxRateMap()));
  if (!Number.isFinite(amount) || amount < 0) throw new QuoteError("Missing conversion. Add an exchange rate in Settings.");
  db.prepare("DELETE FROM market_positions WHERE account_id = ?").run(account.id);
  const insert = db.prepare(
    "INSERT INTO market_positions (account_id, source, symbol, units, name, price, currency, quote_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  );
  for (const p of positions) insert.run(account.id, p.source, p.symbol, p.units, p.name, p.price, p.currency, p.date);
  db.prepare("UPDATE accounts SET tracking = 'market' WHERE id = ?").run(account.id);
  return marketBalance(account.id, amount);
}

type Input = Instrument & { units: number };
type Lookup = typeof getQuote;

// Each refresh fetches a symbol once, even if multiple accounts hold it.
function batchLookup(): Lookup {
  const requests = new Map<string, Promise<Quote>>();
  return (instrument, currency) => {
    const key = instrument.source + ":" + instrument.symbol + (instrument.source === "metal" || instrument.source === "cash" ? currency : "");
    if (!requests.has(key)) requests.set(key, getQuote(instrument, currency));
    return requests.get(key)!;
  };
}

async function valuePositions(account: Account, inputs: Input[], lookup: Lookup) {
  if (!Array.isArray(inputs) || !inputs.length || inputs.length > 100) throw new QuoteError("Enter 1 to 100 holdings.");
  const unique = new Set<string>();
  for (const item of inputs) {
    if (!item || !validInstrument(item) || !Number.isFinite(item.units) || item.units <= 0 || item.units > 1e12) {
      throw new QuoteError("Check each symbol and positive quantity.");
    }
    const key = item.source + ":" + item.symbol;
    if (unique.has(key)) throw new QuoteError("Combine duplicate holdings into one quantity.");
    unique.add(key);
  }
  const prior = positionsFor(account.id);
  return Promise.all(inputs.map(async ({ source, symbol, units }) => {
    try {
      const q = await lookup({ source, symbol }, account.currency);
      const old = prior.find((p) => p.source === source && p.symbol === symbol);
      if (old && (q.date < old.date || q.currency !== old.currency)) throw new QuoteError("Older quote or changed currency.");
      return { ...q, units };
    } catch (error) {
      throw new QuoteError(`${symbol} — ${quoteError(error)}`);
    }
  }));
}

function unchanged(account: Account, old: Position[]) {
  const now = getAccount(account.id);
  if (!now || now.tracking !== account.tracking || now.currency !== account.currency || groupOf(now.type) !== "asset" ||
      JSON.stringify(positionsFor(account.id)) !== JSON.stringify(old)) {
    throw new QuoteError("Account changed during refresh. Please retry.");
  }
}

export async function saveHoldings(id: number, inputs: Input[]) {
  const account = getAccount(id);
  if (!account || groupOf(account.type) !== "asset" || account.tracking === "gold_grams") {
    throw new QuoteError("Choose a manual or market-priced asset account.");
  }
  const prior = positionsFor(id);
  const positions = await valuePositions(account, inputs, batchLookup());
  const conversions = new Set(positions.filter((p) => p.currency !== account.currency).flatMap((p) => [p.currency, account.currency]));
  const missing = [...conversions].filter((c) => exchangeRate("USD", c) === null);
  const rates = await Promise.all(missing.map(async (currency) => {
    try {
      return { currency, ...await referenceRate("USD", currency) };
    } catch {
      throw new QuoteError(`Missing USD/${currency}. Enter the rate in Settings, then retry.`);
    }
  }));
  return transaction(() => {
    unchanged(account, prior);
    for (const r of rates) saveFxRate(r.currency, r.price, "market", r.date);
    return storePositions(account, positions);
  });
}

export function unlinkHoldings(id: number) {
  transaction(() => {
    db.prepare("UPDATE accounts SET tracking = 'value' WHERE id = ? AND tracking = 'market'").run(id);
    db.prepare("DELETE FROM market_positions WHERE account_id = ?").run(id);
  });
}

function updateGold(quote: Quote, report: Report) {
  const today = todayISO();
  const latest = latestGoldPrice();
  if ((latest && latest.date > today) || quote.date < (priceStatus().goldDate ?? latest?.date ?? "")) {
    report.warnings.push("Gold — kept the newer price.");
    return;
  }
  const { changes } = db.prepare(
    `INSERT INTO gold_prices (date, inr_per_gram, origin) VALUES (?, ?, 'market')
     ON CONFLICT(date) DO UPDATE SET inr_per_gram = excluded.inr_per_gram WHERE gold_prices.origin = 'market'`,
  ).run(today, quote.price);
  if (!changes) {
    report.warnings.push("Gold — kept today’s manual price.");
    return;
  }
  setSetting("gold_quote_date", quote.date);
  // Append a snapshot without rebuilding old balances at today's exchange rate.
  for (const account of listAccounts().filter((a) => a.tracking === "gold_grams")) {
    const holding = latestHolding(account.id);
    if (!holding || holding.date > today) continue;
    const rate = exchangeRate("INR", account.currency);
    if (rate === null) {
      report.warnings.push(`${account.name} — missing exchange rate. Kept the previous value.`);
      continue;
    }
    const amount = holding.grams * quote.price * rate;
    if (!marketBalance(account.id, roundMoney(amount, account.currency))) {
      report.warnings.push(`${account.name} — kept today’s manual balance.`);
    }
  }
  report.updated++;
}

const HOUR = 3600000;

export async function refreshMarket(options?: PriceOptions) {
  const automatic = !options;
  const now = Date.now();
  const selected = options ?? priceOptions();
  if (automatic && (!selected.automatic || now - setting("price_attempt", 0) < HOUR)) return null;
  if (options) setSetting("price_options", options);
  setSetting("price_attempt", now);

  const report: Report = { checked: now, updated: 0, warnings: [] };
  const lookup = batchLookup();
  const accounts = listAccounts().filter((a) => a.tracking === "market");
  const previous = accounts.map((a) => positionsFor(a.id));
  const [fx, gold, results] = await Promise.all([
    Promise.all((selected.fx ? neededCurrencies() : []).map(async (currency) => ({
      currency, result: await referenceRate("USD", currency).catch(quoteError),
    }))),
    selected.gold ? lookup({ source: "metal", symbol: "XAU" }, "INR").catch(quoteError) : null,
    Promise.all(accounts.map((a, i) => valuePositions(a, previous[i], lookup).catch(quoteError))),
  ]);

  return transaction(() => {
    // A later refresh or manual change may have completed while the feeds were pending.
    if (setting("price_attempt", 0) !== now) return null;
    const current = priceOptions();
    if (current.fx) for (const { currency, result } of fx) {
      if (typeof result === "string") report.warnings.push(`USD/${currency} — ${result}`);
      else if (saveFxRate(currency, result.price, "market", result.date)) report.updated++;
      else report.warnings.push(`USD/${currency} — kept the manual or newer rate.`);
    }
    if (gold && current.gold) {
      if (typeof gold === "string") report.warnings.push("Gold — " + gold);
      else updateGold(gold, report);
    }
    results.forEach((positions, i) => {
      const account = accounts[i];
      try {
        if (typeof positions === "string") throw new QuoteError(positions);
        const failed = fx.find(({ currency, result }) => typeof result === "string" && positions.some(
          (p) => p.currency !== account.currency && (currency === p.currency || currency === account.currency),
        ));
        if (failed) throw new QuoteError("No current exchange rate. Kept the previous balance.");
        unchanged(account, previous[i]);
        if (storePositions(account, positions)) report.updated++;
        else report.warnings.push(`${account.name} — kept today’s manual balance.`);
      } catch (error) {
        if (!(error instanceof QuoteError)) throw error;
        report.warnings.push(account.name + " — " + error.message);
      }
    });
    setSetting("price_report", report);
    return report;
  });
}
