import "server-only";
import { db, exchangeRate, fxRateMap, getReportingCurrency } from "./db";
import { ACCOUNT_TYPES, type AccountGroup, type AccountType, groupOf, isAccountType, TYPE_ORDER } from "./accountTypes";
import { type Currency, isCurrency, todayISO } from "./format";

export type Account = {
  id: number;
  name: string;
  type: AccountType;
  subtype: string;
  institution: string | null;
  includeInNetWorth: boolean;
  currency: Currency;
  /** Latest balance in the account's own currency. */
  balance: number | null;
  balanceDate: string | null;
  /** Balance as of the start of the selected range (null if the account had no balance yet). */
  startBalance: number | null;
  /** Conversion is unavailable until both rates are supplied. */
  reportingCurrency: Currency;
  convertedBalance: number | null;
  convertedStartBalance: number | null;
  /** "gold_grams" accounts derive their balance from grams held × gold price. */
  tracking: "value" | "gold_grams" | "market";
  /** Latest grams held, for gold_grams accounts. */
  grams: number | null;
};

export type BalanceEntry = { date: string; amount: number };
export type SeriesPoint = { date: string; value: number };

export const RANGES = {
  "1M": "1 month",
  "3M": "3 months",
  "6M": "6 months",
  YTD: "Year to date",
  "1Y": "1 year",
  ALL: "All time",
} as const;
export type Range = keyof typeof RANGES;

export function parseRange(value: string | undefined, fallback: Range = "1M"): Range {
  return value && Object.hasOwn(RANGES, value) ? (value as Range) : fallback;
}

/** What the chart plots: net worth, one side of the balance sheet, or a single account type (like aggregateSnapshots' accountType filter). */
export type SeriesFilter = "net_worth" | AccountGroup | AccountType;

export function parseFilter(value: string | undefined): SeriesFilter {
  if (value === "asset" || value === "liability" || isAccountType(value)) return value;
  return "net_worth";
}

export function rangeStart(range: Range, today = todayISO()): string | null {
  const [y, m, d] = today.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  switch (range) {
    case "1M": date.setUTCMonth(date.getUTCMonth() - 1); break;
    case "3M": date.setUTCMonth(date.getUTCMonth() - 3); break;
    case "6M": date.setUTCMonth(date.getUTCMonth() - 6); break;
    case "1Y": date.setUTCFullYear(date.getUTCFullYear() - 1); break;
    case "YTD": return `${y}-01-01`;
    case "ALL": return null;
  }
  return date.toISOString().slice(0, 10);
}

type AccountRow = {
  id: number;
  name: string;
  type: string;
  subtype: string;
  institution: string | null;
  include_in_net_worth: number;
  currency: string;
  tracking: string;
  grams: number | null;
};
type BalanceRow = { account_id: number; date: string; amount: number };

function loadAccountRows() {
  return db
    .prepare(
      `SELECT a.id, a.name, a.type, a.subtype, a.institution, a.include_in_net_worth, a.currency, a.tracking,
              (SELECT grams FROM holdings h WHERE h.account_id = a.id ORDER BY date DESC LIMIT 1) AS grams
       FROM accounts a ORDER BY a.name`,
    )
    .all() as AccountRow[];
}

function loadBalanceRows() {
  return db.prepare("SELECT account_id, date, amount FROM balances ORDER BY date").all() as BalanceRow[];
}

function rowType(row: AccountRow): AccountType {
  return isAccountType(row.type) ? row.type : "other_asset";
}

function rowCurrency(row: AccountRow): Currency {
  return isCurrency(row.currency) ? row.currency : "USD";
}

function lastOnOrBefore(rows: BalanceRow[], date: string | null) {
  const map = new Map<number, BalanceEntry>();
  for (const r of rows) {
    if (date && r.date > date) break;
    map.set(r.account_id, { date: r.date, amount: r.amount });
  }
  return map;
}

export function listAccounts(range: Range = "1M"): Account[] {
  const rows = loadAccountRows();
  const balances = loadBalanceRows();
  const latest = lastOnOrBefore(balances, null);
  const start = rangeStart(range);
  // For "All time" the comparison point is each account's first recorded balance.
  const startMap = start ? lastOnOrBefore(balances, start) : firstBalances(balances);
  const rates = fxRateMap();
  const reportingCurrency = getReportingCurrency();
  return rows.map((r) => {
    const currency = rowCurrency(r);
    const rate = exchangeRate(currency, reportingCurrency, rates);
    const balance = latest.get(r.id)?.amount ?? null;
    const startBalance = startMap.get(r.id)?.amount ?? null;
    return {
      id: r.id,
      name: r.name,
      type: rowType(r),
      subtype: r.subtype,
      institution: r.institution,
      includeInNetWorth: r.include_in_net_worth === 1,
      currency,
      balance,
      balanceDate: latest.get(r.id)?.date ?? null,
      startBalance,
      reportingCurrency,
      convertedBalance: balance !== null && rate !== null ? balance * rate : null,
      convertedStartBalance: startBalance !== null && rate !== null ? startBalance * rate : null,
      tracking: r.tracking === "gold_grams" || r.tracking === "market" ? r.tracking : "value",
      grams: r.grams,
    };
  });
}

function firstBalances(rows: BalanceRow[]) {
  const map = new Map<number, BalanceEntry>();
  for (const r of rows) if (!map.has(r.account_id)) map.set(r.account_id, { date: r.date, amount: r.amount });
  return map;
}

export function getAccount(id: number): Account | null {
  return listAccounts("ALL").find((a) => a.id === id) ?? null;
}

export function getBalanceHistory(accountId: number): BalanceEntry[] {
  return db.prepare("SELECT date, amount FROM balances WHERE account_id = ? ORDER BY date").all(accountId) as BalanceEntry[];
}

/**
 * One point per date with a balance change, carrying each account's last known
 * balance forward. Liabilities count negatively toward net worth; when plotting
 * liabilities alone they're shown as positive amounts owed. Values use the reporting currency,
 * converting other currencies at today's rate (historical rates aren't stored).
 */
export function getSeries(range: Range, filter: SeriesFilter = "net_worth"): SeriesPoint[] {
  const rates = fxRateMap();
  const reportingCurrency = getReportingCurrency();
  const accounts = new Map<number, { type: AccountType; rate: number }>();
  for (const a of loadAccountRows()) {
    if (a.include_in_net_worth !== 1) continue;
    const rate = exchangeRate(rowCurrency(a), reportingCurrency, rates);
    if (rate !== null) accounts.set(a.id, { type: rowType(a), rate });
  }
  const rows = loadBalanceRows().filter((r) => accounts.has(r.account_id));
  if (rows.length === 0) return [];

  const matches = (type: AccountType) =>
    filter === "net_worth" || filter === type || filter === groupOf(type);
  const sign = (type: AccountType) => (filter === "net_worth" && groupOf(type) === "liability" ? -1 : 1);

  const current = new Map<number, number>();
  const points: SeriesPoint[] = [];
  for (let i = 0; i < rows.length; i++) {
    current.set(rows[i].account_id, rows[i].amount);
    if (i < rows.length - 1 && rows[i + 1].date === rows[i].date) continue;
    let value = 0;
    for (const [id, amount] of current) {
      const { type, rate } = accounts.get(id)!;
      if (matches(type)) value += sign(type) * amount * rate;
    }
    points.push({ date: rows[i].date, value });
  }

  const today = todayISO();
  if (points[points.length - 1].date < today) points.push({ ...points[points.length - 1], date: today });

  const start = rangeStart(range, today);
  if (!start) return points;
  const firstInRange = points.findIndex((p) => p.date >= start);
  if (firstInRange === -1) return points.slice(-1);
  if (firstInRange > 0 && points[firstInRange].date > start) {
    return [{ ...points[firstInRange - 1], date: start }, ...points.slice(firstInRange)];
  }
  return points.slice(firstInRange);
}

export type TypeSummary = {
  type: AccountType;
  display: string;
  color: string;
  group: AccountGroup;
  total: number;
  startTotal: number;
  accounts: Account[];
};

/** Accounts grouped by type in display order, with reporting totals now and at range start (net worth accounts only). */
export function summarizeByType(accounts: Account[]): TypeSummary[] {
  return TYPE_ORDER.map((type) => {
    const members = accounts.filter((a) => a.type === type);
    const counted = members.filter((a) => a.includeInNetWorth);
    return {
      type,
      display: ACCOUNT_TYPES[type].display,
      color: ACCOUNT_TYPES[type].color,
      group: groupOf(type),
      total: counted.reduce((s, a) => s + (a.convertedBalance ?? 0), 0),
      startTotal: counted.reduce((s, a) => s + (a.convertedStartBalance ?? 0), 0),
      accounts: members,
    };
  }).filter((g) => g.accounts.length > 0);
}

export function totals(groups: TypeSummary[]) {
  const sum = (group: AccountGroup, key: "total" | "startTotal") =>
    groups.filter((g) => g.group === group).reduce((s, g) => s + g[key], 0);
  const assets = sum("asset", "total");
  const liabilities = sum("liability", "total");
  return {
    assets,
    liabilities,
    netWorth: assets - liabilities,
    startNetWorth: sum("asset", "startTotal") - sum("liability", "startTotal"),
  };
}

export function getUsdToInr() {
  return exchangeRate("USD", "INR") ?? 0;
}
