import "server-only";
import { db, exchangeRate } from "./db";
import { roundMoney } from "./format";

export type GoldPrice = { date: string; inrPerGram: number };
export type Holding = { date: string; grams: number };

export function listGoldPrices(): GoldPrice[] {
  return db.prepare("SELECT date, inr_per_gram AS inrPerGram FROM gold_prices ORDER BY date").all() as GoldPrice[];
}

export function latestGoldPrice(): GoldPrice | null {
  return listGoldPrices().at(-1) ?? null;
}

export function listHoldings(accountId: number): Holding[] {
  return db.prepare("SELECT date, grams FROM holdings WHERE account_id = ? ORDER BY date").all(accountId) as Holding[];
}

export function latestHolding(accountId: number): Holding | null {
  return listHoldings(accountId).at(-1) ?? null;
}

function lastOnOrBefore<T extends { date: string }>(rows: T[], date: string) {
  let found: T | undefined;
  for (const r of rows) {
    if (r.date > date) break;
    found = r;
  }
  return found;
}

/**
 * Rewrites a gold account's balances from its holdings and the gold price history:
 * one balance on every date where either the grams or the price changed (from the
 * first holding on), valued at the grams and price in effect that day. The price is
 * in INR, so non-INR accounts are converted at the current exchange rate.
 */
export function revalueGoldAccount(accountId: number) {
  const account = db.prepare("SELECT currency FROM accounts WHERE id = ? AND tracking = 'gold_grams'").get(accountId) as { currency: string } | undefined;
  if (!account) return;
  const holdings = listHoldings(accountId);
  const prices = listGoldPrices();
  const inrToAccount = exchangeRate("INR", account.currency);
  // A missing FX rate must never erase a previous valuation or assume a 1:1 conversion.
  if (inrToAccount === null) return;

  db.prepare("DELETE FROM balances WHERE account_id = ?").run(accountId);
  if (holdings.length === 0) return;
  const insert = db.prepare("INSERT INTO balances (account_id, date, amount, origin) VALUES (?, ?, ?, 'market')");
  const dates = [...new Set([...holdings.map((h) => h.date), ...prices.map((p) => p.date)])]
    .filter((d) => d >= holdings[0].date)
    .sort();
  for (const date of dates) {
    const grams = lastOnOrBefore(holdings, date)!.grams;
    // Before the first recorded price, fall back to the earliest one we have.
    const price = lastOnOrBefore(prices, date) ?? prices[0];
    if (!price) continue;
    insert.run(accountId, date, roundMoney(grams * price.inrPerGram * inrToAccount, account.currency));
  }
}

export function revalueAllGoldAccounts() {
  const ids = db.prepare("SELECT id FROM accounts WHERE tracking = 'gold_grams'").all() as { id: number }[];
  for (const { id } of ids) revalueGoldAccount(id);
}
