import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

function csvCell(value: string | number | null) {
  const raw = value === null ? "" : String(value);
  const s = typeof value === "string" && /^\s*[=+@-]/.test(raw) ? "'" + raw : raw;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Exports every balance entry in the same format the importer accepts. */
export function GET() {
  const rows = db
    .prepare(
      `SELECT b.date, a.name AS account, b.amount AS balance, a.type, a.subtype, a.institution, a.currency
       FROM balances b JOIN accounts a ON a.id = b.account_id
       ORDER BY b.date, a.name`,
    )
    .all() as { date: string; account: string; balance: number; type: string; subtype: string; institution: string | null; currency: string }[];

  const lines = ["date,account,balance,type,subtype,institution,currency"];
  for (const r of rows) lines.push([r.date, r.account, r.balance, r.type, r.subtype, r.institution, r.currency].map(csvCell).join(","));

  return new Response(lines.join("\n") + "\n", {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tallyfjord-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
