import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { type Currency, isCurrency, parseDate, todayISO } from "./format";

const DB_PATH = process.env.NETWORTH_DB ?? path.join(process.cwd(), "data", "networth.db");

// v1 stored a single `category`; v2 stores separate type and subtype identifiers.
const LEGACY_CATEGORY_MAP: Record<string, [string, string]> = {
  cash: ["depository", "checking"],
  investment: ["brokerage", "brokerage"],
  retirement: ["brokerage", "retirement"],
  real_estate: ["real_estate", "primary_home"],
  vehicle: ["vehicle", "car"],
  crypto: ["brokerage", "cryptocurrency"],
  other_asset: ["other_asset", "other"],
  credit_card: ["credit", "credit_card"],
  mortgage: ["loan", "mortgage"],
  student_loan: ["loan", "student"],
  loan: ["loan", "loan"],
  other_liability: ["other_liability", "other"],
};

function columns(db: DatabaseSync, table: string) {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
}

function migrateCategories(db: DatabaseSync) {
  const cols = columns(db, "accounts");
  if (!cols.includes("category")) return;
  db.exec("BEGIN");
  try {
    db.exec(`
      ALTER TABLE accounts ADD COLUMN type TEXT NOT NULL DEFAULT 'other_asset';
      ALTER TABLE accounts ADD COLUMN subtype TEXT NOT NULL DEFAULT 'other';
      ALTER TABLE accounts ADD COLUMN include_in_net_worth INTEGER NOT NULL DEFAULT 1;
    `);
    const update = db.prepare("UPDATE accounts SET type = ?, subtype = ? WHERE category = ?");
    for (const [category, [type, subtype]] of Object.entries(LEGACY_CATEGORY_MAP)) update.run(type, subtype, category);
    db.exec("ALTER TABLE accounts DROP COLUMN category");
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function open() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS accounts (
      id                   INTEGER PRIMARY KEY AUTOINCREMENT,
      name                 TEXT NOT NULL UNIQUE COLLATE NOCASE,
      type                 TEXT NOT NULL,
      subtype              TEXT NOT NULL,
      institution          TEXT,
      include_in_net_worth INTEGER NOT NULL DEFAULT 1,
      currency             TEXT NOT NULL DEFAULT 'USD',
      tracking             TEXT NOT NULL DEFAULT 'value',
      created_at           TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Balances are always stored as positive amounts owed/owned, in the account's
    -- currency; liabilities are subtracted when computing net worth.
    CREATE TABLE IF NOT EXISTS balances (
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      date       TEXT NOT NULL,
      amount     REAL NOT NULL,
      PRIMARY KEY (account_id, date)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    -- Rates share one pivot so changing reporting currency never rewrites accounts.
    CREATE TABLE IF NOT EXISTS fx_rates (
      currency TEXT PRIMARY KEY,
      rate REAL NOT NULL CHECK (rate > 0),
      date TEXT NOT NULL,
      origin TEXT NOT NULL CHECK (origin IN ('manual', 'market'))
    );

    -- Weight-tracked accounts (gold): grams held over time. Their balances are
    -- derived as grams × gold price and rewritten whenever either changes.
    CREATE TABLE IF NOT EXISTS holdings (
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      date       TEXT NOT NULL,
      grams      REAL NOT NULL,
      PRIMARY KEY (account_id, date)
    );

    -- Current positions and the last complete set of quotes for each account.
    -- Older valuations live in balances, independent of changes to units.
    CREATE TABLE IF NOT EXISTS market_positions (
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      source     TEXT NOT NULL,
      symbol     TEXT NOT NULL,
      units      REAL NOT NULL CHECK (units > 0),
      name       TEXT NOT NULL,
      price      REAL NOT NULL CHECK (price > 0),
      currency   TEXT NOT NULL,
      quote_date TEXT NOT NULL,
      PRIMARY KEY (account_id, source, symbol)
    );

    -- Gold price per gram in INR, by date.
    CREATE TABLE IF NOT EXISTS gold_prices (
      date          TEXT PRIMARY KEY,
      inr_per_gram  REAL NOT NULL
    );
  `);
  migrateCategories(db);
  // v3: per-account currency (balances are stored in the account's own currency).
  if (!columns(db, "accounts").includes("currency")) {
    db.exec("ALTER TABLE accounts ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD'");
  }
  // v4: 'value' (balances entered directly) or 'gold_grams' (balance = grams × gold price).
  if (!columns(db, "accounts").includes("tracking")) {
    db.exec("ALTER TABLE accounts ADD COLUMN tracking TEXT NOT NULL DEFAULT 'value'");
  }
  // Pre-existing values, manual edits and CSV imports win over same-day refreshes.
  for (const table of ["balances", "gold_prices"]) {
    if (!columns(db, table).includes("origin")) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN origin TEXT NOT NULL DEFAULT 'manual'`);
    }
  }
  return db;
}

// Next.js imports routes in parallel during builds. Only open the file when
// a query runs, then reuse that connection across requests and hot reloads.
const g = globalThis as unknown as { __networthDb?: DatabaseSync };
function connection() {
  return (g.__networthDb ??= open());
}

export const db = {
  prepare(sql: string) {
    return connection().prepare(sql);
  },
  exec(sql: string) {
    connection().exec(sql);
  },
};

export function transaction<T>(fn: () => T): T {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function getReportingCurrency(): Currency {
  const code = db.prepare("SELECT value FROM settings WHERE key = 'reporting_currency'").get()?.value;
  return isCurrency(code) ? code : "USD";
}

export function setReportingCurrency(currency: Currency) {
  if (!isCurrency(currency)) throw new Error("Choose a valid reporting currency.");
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('reporting_currency', ?)").run(currency);
}

export type FxRate = { currency: Currency; rate: number; date: string; origin: "manual" | "market" };

/** Units of each currency per 1 USD. A blank date means a legacy rate of unknown age. */
export function listFxRates(): FxRate[] {
  const rows = db.prepare("SELECT currency, rate, date, origin FROM fx_rates ORDER BY currency").all() as FxRate[];
  // The original schema and financial_tracker importer store just one undated rate.
  if (!rows.some((row) => row.currency === "INR")) {
    const legacy = Number(db.prepare("SELECT value FROM settings WHERE key = 'usd_to_inr'").get()?.value);
    if (Number.isFinite(legacy) && legacy > 0) {
      rows.push({ currency: "INR", rate: legacy, date: "", origin: "manual" });
    }
  }
  return rows;
}

export function saveFxRate(currency: Currency, rate: number, origin: FxRate["origin"] = "manual", date = todayISO()) {
  if (!isCurrency(currency) || currency === "USD" || !Number.isFinite(rate) || rate <= 0 ||
      !Number.isFinite(1 / rate) || parseDate(date) !== date) {
    throw new Error("Enter a valid currency, date and positive rate per USD.");
  }
  const { changes } = db.prepare(
    `INSERT INTO fx_rates (currency, rate, date, origin) VALUES (?, ?, ?, ?)
     ON CONFLICT(currency) DO UPDATE SET rate = excluded.rate, date = excluded.date, origin = excluded.origin
     WHERE excluded.origin = 'manual' OR excluded.date > fx_rates.date
        OR (excluded.date = fx_rates.date AND fx_rates.origin = 'market')`,
  ).run(currency, rate, date, origin);
  return changes > 0;
}

export function fxRateMap(): Map<Currency, number> {
  const map = new Map(listFxRates().map((row) => [row.currency, row.rate]));
  map.set("USD", 1);
  return map;
}

/** One unit of 'from' in 'to'. A single-currency portfolio always works offline. */
export function exchangeRate(from: Currency, to: Currency, rates = fxRateMap()): number | null {
  if (from === to) return 1;
  const a = rates.get(from), b = rates.get(to);
  if (!a || !b || !Number.isFinite(b / a) || b / a <= 0) return null;
  return b / a;
}

/** Include currencies from positions and weight-tracked gold as well as balances. */
export function neededCurrencies(): Currency[] {
  const codes = db.prepare(`
    SELECT currency FROM accounts
    UNION SELECT currency FROM market_positions
    UNION SELECT 'INR' WHERE EXISTS (SELECT 1 FROM accounts WHERE tracking = 'gold_grams')
    UNION SELECT ? AS currency
    ORDER BY currency
  `).all(getReportingCurrency());
  return codes.map((row) => row.currency).filter(isCurrency).filter((c) => c !== "USD");
}

/** Missing rates only matter when converting across currencies. */
export function missingCurrencies(includedOnly = false): Currency[] {
  const pairs = db.prepare(`
    SELECT currency AS src, ? AS dest FROM accounts
      WHERE include_in_net_worth = 1 OR ? = 0
    UNION SELECT 'INR', currency FROM accounts
      WHERE tracking = 'gold_grams' AND (include_in_net_worth = 1 OR ? = 0)
    UNION SELECT p.currency, a.currency FROM market_positions p JOIN accounts a ON a.id = p.account_id
      WHERE a.include_in_net_worth = 1 OR ? = 0
  `).all(getReportingCurrency(), Number(includedOnly), Number(includedOnly), Number(includedOnly)) as {src: Currency; dest: Currency}[];
  const rates = fxRateMap();
  const missing = new Set<Currency>();
  for (const { src, dest } of pairs) {
    if (src === dest) continue;
    for (const code of [src, dest]) if (!rates.has(code)) missing.add(code);
  }
  return [...missing].sort();
}
