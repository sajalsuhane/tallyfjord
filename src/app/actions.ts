"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, getReportingCurrency, saveFxRate, setReportingCurrency, transaction } from "@/lib/db";
import { revalueAllGoldAccounts, revalueGoldAccount } from "@/lib/gold";
import { markManualPrice } from "@/lib/prices";
import { groupOf, type AccountType, defaultSubtype, isAccountType, isValidSubtype, type TypeAndSubtype } from "@/lib/accountTypes";
import { type Currency, isCurrency, parseAmount, parseDate, todayISO } from "@/lib/format";

function str(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

/** Reads type + subtype fields, falling back to the type's first subtype if the pair is inconsistent. */
function typeFields(form: FormData): TypeAndSubtype {
  const type = str(form, "type");
  if (!isAccountType(type)) throw new Error("Choose an account type");
  const subtype = str(form, "subtype");
  return { type, subtype: isValidSubtype(type, subtype) ? subtype : defaultSubtype(type) };
}

function currencyField(form: FormData): Currency {
  const c = str(form, "currency");
  return isCurrency(c) ? c : getReportingCurrency();
}

function upsertBalance(accountId: number, date: string, amount: number) {
  db.prepare(
    `INSERT INTO balances (account_id, date, amount) VALUES (?, ?, ?)
     ON CONFLICT(account_id, date) DO UPDATE SET amount = excluded.amount, origin = 'manual'`,
  ).run(accountId, date, Math.abs(amount));
}

function upsertHolding(accountId: number, date: string, grams: number) {
  if (!isGoldAccount(accountId)) throw new Error("Choose a weight-tracked account.");
  db.prepare(
    `INSERT INTO holdings (account_id, date, grams) VALUES (?, ?, ?)
     ON CONFLICT(account_id, date) DO UPDATE SET grams = excluded.grams`,
  ).run(accountId, date, Math.abs(grams));
  revalueGoldAccount(accountId);
}

function refresh() {
  revalidatePath("/", "layout");
}

export async function createAccount(form: FormData) {
  const name = str(form, "name");
  if (!name) return { error: "Enter a name." };
  if (db.prepare("SELECT id FROM accounts WHERE name = ?").get(name)) return { error: "This account name is already in use." };
  const { type, subtype } = typeFields(form);
  const amount = parseAmount(str(form, "balance"));
  const date = parseDate(str(form, "date")) ?? todayISO();

  const trackGold = groupOf(type) === "asset" && form.get("trackGold") === "on";
  const market = !trackGold && groupOf(type) === "asset" && form.get("trackMarket") === "on";
  if (!market && str(form, "balance") && (amount === null || !Number.isFinite(amount))) {
    return { error: "Enter a valid amount." };
  }
  const id = transaction(() => {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO accounts (name, type, subtype, institution, currency, tracking) VALUES (?, ?, ?, ?, ?, ?)")
      .run(name, type, subtype, str(form, "institution") || null, currencyField(form), trackGold ? "gold_grams" : "value");
    const id = Number(lastInsertRowid);
    if (trackGold) {
      // The balance field holds grams for gold accounts.
      if (amount !== null) upsertHolding(id, date, amount);
    } else if (!market && amount !== null) {
      upsertBalance(id, date, amount);
    }
    return id;
  });
  refresh();
  redirect(market ? `/prices?account=${id}` : `/accounts/${id}`);
}

export async function updateAccount(id: number, form: FormData) {
  const name = str(form, "name");
  if (!name) throw new Error("Name is required");
  const { type, subtype } = typeFields(form);
  const previous = db.prepare("SELECT currency, tracking, type, subtype FROM accounts WHERE id = ?").get(id);
  if (previous?.tracking === "market" && groupOf(type) !== "asset") throw new Error("Stop market tracking first.");
  const preserved = previous?.type === type && previous.subtype === str(form, "subtype") ? previous.subtype : subtype;
  const currency = previous?.tracking === "market" ? previous.currency : currencyField(form);
  db.prepare(
    "UPDATE accounts SET name = ?, type = ?, subtype = ?, institution = ?, include_in_net_worth = ?, currency = ? WHERE id = ?",
  ).run(name, type, preserved, str(form, "institution") || null, form.get("includeInNetWorth") ? 1 : 0, currency, id);
  if (isGoldAccount(id)) revalueGoldAccount(id);
  refresh();
}

export async function deleteAccount(id: number) {
  db.prepare("DELETE FROM accounts WHERE id = ?").run(id);
  refresh();
  redirect("/accounts");
}

export async function addBalance(accountId: number, form: FormData) {
  const amount = parseAmount(str(form, "balance"));
  const date = parseDate(str(form, "date")) ?? todayISO();
  if (amount === null) throw new Error("Enter a valid balance");
  upsertBalance(accountId, date, amount);
  refresh();
}

export async function deleteBalance(accountId: number, date: string) {
  db.prepare("DELETE FROM balances WHERE account_id = ? AND date = ?").run(accountId, date);
  refresh();
}

/** Bulk "update all balances" form: fields named balance-<accountId>. Blank fields are skipped. */
export async function updateAllBalances(form: FormData) {
  const date = parseDate(str(form, "date")) ?? todayISO();
  transaction(() => {
    const goldPrice = parseAmount(str(form, "goldPrice"));
    if (goldPrice !== null && goldPrice > 0) upsertGoldPrice(date, goldPrice);
    for (const [key, value] of form.entries()) {
      const match = key.match(/^(balance|grams)-(\d+)$/);
      if (!match) continue;
      const amount = parseAmount(String(value));
      if (amount === null) continue;
      if (match[1] === "grams") upsertHolding(Number(match[2]), date, amount);
      else upsertBalance(Number(match[2]), date, amount);
    }
    if (goldPrice !== null) revalueAllGoldAccounts();
  });
  refresh();
  redirect("/accounts");
}

export async function updateReportingCurrency(form: FormData) {
  const currency = str(form, "currency");
  if (!isCurrency(currency)) throw new Error("Select a currency.");
  setReportingCurrency(currency);
  refresh();
}

export async function updateExchangeRate(form: FormData) {
  const currency = str(form, "currency");
  const rate = parseAmount(str(form, "rate"));
  if (!isCurrency(currency) || currency === "USD" || rate === null || rate <= 0 || !Number.isFinite(rate)) {
    throw new Error("Choose a currency and a positive rate per US dollar.");
  }
  transaction(() => {
    saveFxRate(currency, rate);
    markManualPrice("fx");
    if (currency === "INR") revalueAllGoldAccounts();
    else {
      const gold = db.prepare("SELECT id FROM accounts WHERE tracking = 'gold_grams' AND currency = ?").all(currency);
      for (const account of gold) revalueGoldAccount(Number(account.id));
    }
  });
  refresh();
}

function isGoldAccount(id: number) {
  const row = db.prepare("SELECT tracking FROM accounts WHERE id = ?").get(id) as { tracking: string } | undefined;
  return row?.tracking === "gold_grams";
}

function upsertGoldPrice(date: string, inrPerGram: number) {
  markManualPrice("gold");
  db.prepare(
    `INSERT INTO gold_prices (date, inr_per_gram) VALUES (?, ?)
     ON CONFLICT(date) DO UPDATE SET inr_per_gram = excluded.inr_per_gram, origin = 'manual'`,
  ).run(date, inrPerGram);
}

export async function setGoldPrice(form: FormData) {
  const price = parseAmount(str(form, "goldPrice"));
  if (price === null || price <= 0) throw new Error("Enter a positive price per gram");
  transaction(() => {
    upsertGoldPrice(parseDate(str(form, "date")) ?? todayISO(), price);
    revalueAllGoldAccounts();
  });
  refresh();
}

export async function deleteGoldPrice(date: string) {
  transaction(() => {
    db.prepare("DELETE FROM gold_prices WHERE date = ?").run(date);
    markManualPrice("gold");
    revalueAllGoldAccounts();
  });
  refresh();
}

export async function setHolding(accountId: number, form: FormData) {
  const grams = parseAmount(str(form, "grams"));
  if (grams === null) throw new Error("Enter grams held");
  transaction(() => upsertHolding(accountId, parseDate(str(form, "date")) ?? todayISO(), grams));
  refresh();
}

export async function deleteHolding(accountId: number, date: string) {
  transaction(() => {
    db.prepare("DELETE FROM holdings WHERE account_id = ? AND date = ?").run(accountId, date);
    revalueGoldAccount(accountId);
  });
  refresh();
}

/** Switch a value-tracked account to grams of gold, starting from the given weight. Its old balances are replaced. */
export async function startGoldTracking(accountId: number, form: FormData) {
  const grams = parseAmount(str(form, "grams"));
  if (grams === null || grams < 0) throw new Error("Enter grams held");
  transaction(() => {
    if (!db.prepare("UPDATE accounts SET tracking = 'gold_grams' WHERE id = ? AND tracking = 'value'").run(accountId).changes) {
      throw new Error("Choose a manual account.");
    }
    upsertHolding(accountId, parseDate(str(form, "date")) ?? todayISO(), grams);
  });
  refresh();
}

/** Back to plain balances: the derived balances stay as ordinary entries; grams history is dropped. */
export async function stopGoldTracking(accountId: number) {
  transaction(() => {
    db.prepare("UPDATE accounts SET tracking = 'value' WHERE id = ?").run(accountId);
    db.prepare("DELETE FROM holdings WHERE account_id = ?").run(accountId);
  });
  refresh();
}

export type ImportRow = {
  date: string;
  account: string;
  balance: number;
  type: TypeAndSubtype | null;
  currency: Currency | null;
};
export type ImportResult = { inserted: number; accountsCreated: string[] };

export async function importBalances(rows: ImportRow[], defaultType: AccountType): Promise<ImportResult> {
  if (!isAccountType(defaultType)) throw new Error("Invalid default type");
  const accountsCreated: string[] = [];
  let inserted = 0;
  const defaultCurrency = getReportingCurrency();
  transaction(() => {
    const findAccount = db.prepare("SELECT id FROM accounts WHERE name = ?");
    const insertAccount = db.prepare("INSERT INTO accounts (name, type, subtype, currency) VALUES (?, ?, ?, ?)");
    const ids = new Map<string, number>();
    const findCurrency = db.prepare("SELECT currency FROM accounts WHERE id = ?");
    for (const row of rows) {
      const date = parseDate(row.date);
      const name = row.account.trim();
      if (!date || !Number.isFinite(row.balance) || !name) continue;
      let id = ids.get(name.toLowerCase());
      if (id === undefined) {
        const existing = findAccount.get(name) as { id: number } | undefined;
        if (existing) {
          id = existing.id;
        } else {
          const t =
            row.type && isAccountType(row.type.type) && isValidSubtype(row.type.type, row.type.subtype)
              ? row.type
              : { type: defaultType, subtype: defaultSubtype(defaultType) };
          const currency = row.currency && isCurrency(row.currency) ? row.currency : defaultCurrency;
          id = Number(insertAccount.run(name, t.type, t.subtype, currency).lastInsertRowid);
          accountsCreated.push(name);
        }
        ids.set(name.toLowerCase(), id);
      }
      if (row.currency && row.currency !== findCurrency.get(id)?.currency) {
        throw new Error("Currency mismatch. Use a separate account name for each currency.");
      }
      upsertBalance(id, date, row.balance);
      inserted++;
    }
  });
  refresh();
  return { inserted, accountsCreated };
}
