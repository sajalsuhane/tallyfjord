#!/usr/bin/env node
// One-off importer from the old financial_tracker app (finance.db).
//
//   node scripts/import-financial-tracker.mjs <finance.db> [--target data/networth.db] [--dry-run] [--delete-account NAME]
//
// The source database is opened read-only. Values are computed the way the old app's
// src/routes/networth.js does, using its cached NAVs, gold price and USD/INR rate
// (no network calls). Re-running is safe: accounts are matched by name and balances
// are upserted by date. The target is backed up before any write.

import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const VALUE_OPTIONS = new Set(["--target", "--delete-account"]);
const sourcePath = args.find((a, i) => !a.startsWith("--") && !VALUE_OPTIONS.has(args[i - 1]));
if (!sourcePath) {
  console.error("usage: import-financial-tracker.mjs <finance.db> [--target data/networth.db] [--dry-run] [--delete-account NAME]");
  process.exit(1);
}
const sourceDir = path.dirname(path.dirname(path.resolve(sourcePath)));
const targetPath = path.resolve(option("--target", "data/networth.db"));
const dryRun = flag("--dry-run");
const deleteName = option("--delete-account", null);

const src = new DatabaseSync(sourcePath, { readOnly: true });
const all = (sql, ...p) => src.prepare(sql).all(...p);
const setting = (key) => all("SELECT value, updated_at FROM settings WHERE key = ?", key)[0];

const usdToInr = Number(setting("usd_to_inr")?.value);
const gold = setting("gold_price_inr_per_gram");
const today = new Date().toISOString().slice(0, 10);
const users = new Map(all("SELECT id, name FROM users").map((u) => [u.id, u.name]));
const primaryUser = Math.min(...users.keys());

/** Second and later household members get "(Name)" appended unless the name already says whose it is. */
function owned(name, userId) {
  const owner = users.get(userId);
  if (userId === primaryUser || !owner || name.toLowerCase().includes(owner.toLowerCase())) return name;
  return `${name} (${owner})`;
}

const isoDate = (d) => (/^\d{2}-\d{2}-\d{4}$/.test(d) ? d.split("-").reverse().join("-") : d.slice(0, 10));

function navHistory(code) {
  return all("SELECT nav_value, nav_date FROM nav_history WHERE scheme_code = ?", code)
    .map((r) => ({ date: isoDate(r.nav_date), nav: r.nav_value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** networth.js calcFdValue, evaluated at an arbitrary date. */
function fdValue(fd, at) {
  const n = { Monthly: 12, Quarterly: 4, "Half-Yearly": 2, Yearly: 1 }[fd.compounding] || 4;
  const years = (new Date(at) - new Date(fd.start_date)) / (365.25 * 864e5);
  return years < 0 ? fd.principal : fd.principal * Math.pow(1 + fd.interest_rate / 100 / n, n * years);
}

function monthEnds(from, to) {
  const out = [];
  const d = new Date(from + "T00:00:00Z");
  d.setUTCDate(1);
  for (;;) {
    const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    if (end >= to) break;
    if (end >= from) out.push(end);
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return [from, ...out, to];
}

function parseCsv(text, delimiter = ",") {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

/**
 * 401k history: exact balances on the statement's opening and closing dates; in between, each fund's
 * units are rolled back through the transaction file and priced at the nearest known fund price
 * (linear interpolation between the Jan 1 implied price, transaction prices and the closing price).
 */
function history401k(accountId, closingDate) {
  const funds = all("SELECT fund_name, units, fund_price, opening_balance, closing_balance, date_range FROM accounts_401k_funds WHERE account_401k_id = ?", accountId);
  const total = (key) => funds.reduce((s, f) => s + (f[key] || 0), 0);
  const txnPath = path.join(sourceDir, "401k_transactions.csv");
  const openingDate = (() => {
    const m = funds[0]?.date_range?.match(/^(\w+ \d+, \d{4})/);
    return m ? new Date(m[1] + " UTC").toISOString().slice(0, 10) : null;
  })();
  if (!fs.existsSync(txnPath) || !openingDate) {
    return { points: [{ date: closingDate, amount: total("closing_balance") }], note: "closing balance only (no transaction file)" };
  }
  const txns = parseCsv(fs.readFileSync(txnPath, "utf8")).map((t) => ({
    date: (([m, d, y]) => `${y}-${m}-${d}`)(t["VALUATION DATE"].split("-")),
    fund: t["FUND"],
    units: Number(t["FUND UNITS"]),
    price: Number(t["FUND NAV/PRICE"]),
  }));
  const priceAt = (prices, date) => {
    const before = prices.filter((p) => p.date <= date).at(-1);
    const after = prices.find((p) => p.date >= date);
    if (!before) return after.price;
    if (!after || after.date === before.date) return before.price;
    const t = (Date.parse(date) - Date.parse(before.date)) / (Date.parse(after.date) - Date.parse(before.date));
    return before.price + t * (after.price - before.price);
  };
  const fundState = funds.map((f) => {
    const own = txns.filter((t) => t.fund === f.fund_name);
    const unitsAtOpen = f.units - own.reduce((s, t) => s + t.units, 0);
    const prices = [
      { date: openingDate, price: unitsAtOpen > 0 ? f.opening_balance / unitsAtOpen : f.fund_price },
      ...own.map((t) => ({ date: t.date, price: t.price })),
      { date: closingDate, price: f.fund_price },
    ].sort((a, b) => a.date.localeCompare(b.date));
    return { f, own, prices };
  });
  const middle = [...new Set(txns.map((t) => t.date))].filter((d) => d > openingDate && d < closingDate).sort();
  const points = [{ date: openingDate, amount: total("opening_balance") }];
  for (const date of middle) {
    let amount = 0;
    for (const { f, own, prices } of fundState) {
      const units = f.units - own.filter((t) => t.date > date).reduce((s, t) => s + t.units, 0);
      amount += units * priceAt(prices, date);
    }
    points.push({ date, amount });
  }
  points.push({ date: closingDate, amount: total("closing_balance") });
  return { points, note: `${points.length} points (opening and closing exact, ${middle.length} estimated from transactions)` };
}

// ---------------------------------------------------------------------------------------------
const plan = []; // { name, type, subtype, institution, currency, points: [{date, amount}], note }

for (const a of all("SELECT * FROM accounts_savings")) {
  plan.push({ name: owned(a.account_name, a.user_id), type: "depository", subtype: "savings", institution: a.provider, currency: a.currency,
    points: [{ date: a.updated_at.slice(0, 10), amount: a.balance }], note: `APY ${a.apy}%` });
}
for (const a of all("SELECT * FROM accounts_hsa")) {
  plan.push({ name: owned(a.account_name, a.user_id), type: "brokerage", subtype: "health_savings_account", institution: a.provider, currency: a.currency,
    points: [{ date: a.updated_at.slice(0, 10), amount: a.cash_balance + a.invested_balance }], note: `cash ${a.cash_balance} + invested ${a.invested_balance}` });
}
for (const a of all("SELECT * FROM accounts_401k")) {
  const range = all("SELECT date_range FROM accounts_401k_funds WHERE account_401k_id = ? LIMIT 1", a.id)[0]?.date_range;
  const closing = range?.match(/- (\w+ \d+, \d{4})$/);
  const closingDate = closing ? new Date(closing[1] + " UTC").toISOString().slice(0, 10) : a.updated_at.slice(0, 10);
  const { points, note } = history401k(a.id, closingDate);
  plan.push({ name: owned(a.account_name, a.user_id), type: "brokerage", subtype: "st_401k", institution: a.provider, currency: a.currency, points, note });
}
for (const a of all("SELECT * FROM accounts_fd")) {
  plan.push({ name: owned(`${a.bank_name} FD`, a.user_id), type: "depository", subtype: "cd", institution: a.bank_name, currency: a.currency,
    points: monthEnds(a.start_date, a.maturity_date < today ? a.maturity_date : today).map((date) => ({ date, amount: fdValue(a, date) })),
    note: `${a.interest_rate}% ${a.compounding}, matures ${a.maturity_date}; monthly values from the FD formula` });
}
for (const a of all("SELECT * FROM accounts_gold")) {
  plan.push({ name: owned(a.account_name, a.user_id), type: "valuables", subtype: "other", institution: a.provider, currency: a.currency,
    points: [{ date: gold.updated_at.slice(0, 10), amount: a.grams_held * Number(gold.value) }],
    gold: { date: gold.updated_at.slice(0, 10), grams: a.grams_held, inrPerGram: Number(gold.value) },
    note: `${a.grams_held} g × ₹${Number(gold.value).toFixed(0)}/g (price saved ${gold.updated_at.slice(0, 10)})` });
}
for (const a of all("SELECT * FROM accounts_mf")) {
  const navs = navHistory(a.scheme_code);
  const points = navs.map((n) => ({ date: n.date, amount: n.nav * a.units_held }));
  if (a.purchase_date && a.avg_purchase_nav && !points.some((p) => p.date <= a.purchase_date)) {
    points.unshift({ date: a.purchase_date, amount: a.avg_purchase_nav * a.units_held });
  }
  plan.push({ name: owned(a.fund_name, a.user_id), type: "brokerage", subtype: "mutual_fund", institution: a.platform, currency: a.currency, points,
    note: `${a.units_held} units; ${navs.length} cached NAVs + purchase cost` });
}
for (const a of all("SELECT * FROM accounts_nps")) {
  const scheme = a.scheme_code?.match(/SCHEME (\w)/)?.[1];
  const label = { E: "Equity", C: "Corporate Bonds", G: "Govt Securities", A: "Alternative" }[scheme] ?? a.fund_scheme;
  const navs = navHistory(a.scheme_code);
  plan.push({ name: owned(`NPS ${a.tier} – Scheme ${scheme} (${label})`, a.user_id), type: "brokerage", subtype: "pension", institution: a.provider,
    currency: a.currency, points: navs.map((n) => ({ date: n.date, amount: n.nav * a.units_held })), note: `${a.units_held} units; ${navs.length} cached NAVs` });
}

// ---------------------------------------------------------------------------------------------
const fmt = (n, c) => new Intl.NumberFormat(c === "INR" ? "en-IN" : "en-US", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(n);
console.log(`Source: ${sourcePath}  (USD/INR ${usdToInr})\nTarget: ${targetPath}${dryRun ? "  [dry run]" : ""}\n`);
for (const p of plan) {
  const last = p.points.at(-1);
  console.log(`${p.name.padEnd(48)} ${(p.type + "/" + p.subtype).padEnd(34)} ${fmt(last?.amount ?? 0, p.currency).padStart(14)}  ${p.points.length} pts  ${p.note}`);
}
if (dryRun) process.exit(0);

const dst = new DatabaseSync(targetPath);
const cols = dst.prepare("PRAGMA table_info(accounts)").all().map((c) => c.name);
if (!cols.includes("currency") || !cols.includes("subtype") || !cols.includes("tracking")) {
  console.error("\nTarget schema is out of date: start the app once (npm run dev) so it migrates, then re-run.");
  process.exit(1);
}
const backup = targetPath.replace(/\.db$/, `.backup-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
dst.exec(`VACUUM INTO '${backup.replace(/'/g, "''")}'`);
console.log(`\nBacked up target to ${backup}`);

dst.exec("BEGIN");
try {
  if (deleteName) {
    const { changes } = dst.prepare("DELETE FROM accounts WHERE name = ?").run(deleteName);
    console.log(`Deleted account "${deleteName}": ${changes} row(s)`);
  }
  if (Number.isFinite(usdToInr) && usdToInr > 0) {
    dst.prepare("INSERT INTO settings (key, value) VALUES ('usd_to_inr', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(usdToInr));
  }
  const find = dst.prepare("SELECT id FROM accounts WHERE name = ?");
  const insert = dst.prepare("INSERT INTO accounts (name, type, subtype, institution, currency, tracking) VALUES (?, ?, ?, ?, ?, ?)");
  // Gold is tracked by weight: grams + price are stored; the balance written below is grams × price on that date.
  const setTracking = dst.prepare("UPDATE accounts SET tracking = 'gold_grams' WHERE id = ?");
  const holding = dst.prepare(
    "INSERT INTO holdings (account_id, date, grams) VALUES (?, ?, ?) ON CONFLICT(account_id, date) DO UPDATE SET grams = excluded.grams",
  );
  const goldPrice = dst.prepare(
    "INSERT INTO gold_prices (date, inr_per_gram) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET inr_per_gram = excluded.inr_per_gram",
  );
  const upsert = dst.prepare(
    "INSERT INTO balances (account_id, date, amount) VALUES (?, ?, ?) ON CONFLICT(account_id, date) DO UPDATE SET amount = excluded.amount",
  );
  let created = 0, balances = 0;
  for (const p of plan) {
    let id = find.get(p.name)?.id;
    if (id === undefined) {
      id = Number(insert.run(p.name, p.type, p.subtype, p.institution, p.currency, p.gold ? "gold_grams" : "value").lastInsertRowid);
      created++;
    }
    if (p.gold) {
      setTracking.run(id);
      holding.run(id, p.gold.date, p.gold.grams);
      goldPrice.run(p.gold.date, p.gold.inrPerGram);
    }
    for (const pt of p.points) {
      upsert.run(id, pt.date, Math.round(Math.abs(pt.amount) * 100) / 100);
      balances++;
    }
  }
  dst.exec("COMMIT");
  console.log(`Imported ${plan.length} accounts (${created} new), ${balances} balance entries.`);
} catch (err) {
  dst.exec("ROLLBACK");
  throw err;
}
