import "server-only";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";
import type { Account } from "./queries";

// Only look up a suggestion when editing a previously imported single-fund account.
// The old MF identifier may be a private folio. Never read it for a price lookup.
export function legacyHint(account: Account) {
  const file = process.env.FINANCIAL_TRACKER_DB ?? path.resolve("..", "financial_tracker", "data", "finance.db");
  if (account.tracking !== "value" || account.currency !== "INR" ||
      !["mutual_fund", "pension"].includes(account.subtype) || !fs.existsSync(file)) return null;
  let src: DatabaseSync | undefined;
  try {
    src = new DatabaseSync(file, { readOnly: true });
    const pension = account.subtype === "pension";
    const rows = src.prepare(pension
      ? "SELECT tier, scheme_code AS name, units_held, updated_at FROM accounts_nps"
      : "SELECT fund_name AS name, units_held, updated_at FROM accounts_mf").all();
    const matches = rows.filter((r) => {
      if (!pension) return r.name === account.name;
      const letter = String(r.name).match(/SCHEME ([ECGA])\b/i)?.[1];
      return letter && account.name.startsWith(`NPS ${r.tier} – Scheme ${letter} (`);
    });
    if (matches.length !== 1) return null;
    const { name, updated_at, units_held } = matches[0];
    if (typeof units_held !== "number" || units_held <= 0 || typeof name !== "string" || /\d{5}/.test(name)) return null;
    return {
      query: name.replace(/\b(management|limited|plan|fund)\b/gi, "").replace(/\s+/g, " ").trim(),
      units: units_held, date: String(updated_at).slice(0, 10),
    };
  } catch {
    return null;
  } finally {
    src?.close();
  }
}
