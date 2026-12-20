"use client";

import Link from "next/link";
import Papa from "papaparse";
import { useMemo, useState, useTransition } from "react";
import { importBalances, type ImportResult, type ImportRow } from "@/app/actions";
import { ACCOUNT_TYPES, type AccountType, defaultSubtype, guessType, subtypeDisplay, TYPE_ORDER } from "@/lib/accountTypes";
import { formatMoneyCents, isCurrency, parseAmount, parseDate } from "@/lib/format";

type Field = "date" | "account" | "balance" | "category" | "currency";
const FIELDS: { key: Field; label: string; required: boolean; patterns: RegExp }[] = [
  { key: "date", label: "Date", required: true, patterns: /date|as.?of|day/i },
  { key: "account", label: "Account", required: true, patterns: /account|name/i },
  { key: "balance", label: "Balance", required: true, patterns: /balance|amount|value/i },
  { key: "category", label: "Type", required: false, patterns: /categor|type|class/i },
  { key: "currency", label: "Currency", required: false, patterns: /currency|ccy/i },
];

export function ImportForm({ currency }: { currency: string }) {
  const [dayFirst, setDayFirst] = useState(false);
  const [headers, setHeaders] = useState<string[]>([]);
  const [data, setData] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<Field, string>>({ date: "", account: "", balance: "", category: "", currency: "" });
  const [defaultType, setDefaultType] = useState<AccountType>("depository");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onFile(file: File) {
    setResult(null);
    setError(null);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: ({ data, meta }) => {
        const cols = meta.fields ?? [];
        setHeaders(cols);
        setData(data);
        const auto = { date: "", account: "", balance: "", category: "", currency: "" } as Record<Field, string>;
        for (const f of FIELDS) auto[f.key] = cols.find((c) => f.patterns.test(c) && !Object.values(auto).includes(c)) ?? "";
        setMapping(auto);
      },
      error: (err) => setError(err.message),
    });
  }

  const { rows, skipped } = useMemo(() => {
    const rows: ImportRow[] = [];
    let skipped = 0;
    if (!mapping.date || !mapping.account || !mapping.balance) return { rows, skipped };
    for (const r of data) {
      const raw = (r[mapping.date] ?? "").trim();
      const date = parseDate(dayFirst ? raw.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/, "$2/$1/$3") : raw);
      const balance = parseAmount(r[mapping.balance] ?? "");
      const account = (r[mapping.account] ?? "").trim();
      if (!date || balance === null || !account) {
        skipped++;
        continue;
      }
      // Fall back to guessing from the account name ("Fidelity 401k" -> Investments / 401k).
      const type = (mapping.category ? guessType(r[mapping.category] ?? "") : null) ?? guessType(account);
      const code = mapping.currency ? (r[mapping.currency] ?? "").trim().toUpperCase() : "";
      if (code && !isCurrency(code)) {
        skipped++;
        continue;
      }
      rows.push({ date, account, balance, type, currency: code || null });
    }
    return { rows, skipped };
  }, [data, mapping, dayFirst]);

  const accountCount = new Set(rows.map((r) => r.account.toLowerCase())).size;

  function submit() {
    startTransition(async () => {
      try {
        setResult(await importBalances(rows, defaultType));
        setData([]);
        setHeaders([]);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    });
  }

  return (
    <div className="space-y-4">
      <label className="card flex cursor-pointer flex-col items-center gap-1 border-dashed p-8 text-center hover:border-accent">
        <span className="text-sm font-medium">Choose a CSV file</span>
        <span className="text-xs text-muted">Nothing is saved until you confirm the import</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </label>

      {error && <p className="rounded-lg bg-negative/10 p-3 text-sm text-negative">{error}</p>}

      {result && (
        <div className="card p-4 text-sm">
          Imported <strong>{result.inserted}</strong> balance entries
          {result.accountsCreated.length > 0 && <> and created {result.accountsCreated.length} new accounts ({result.accountsCreated.join(", ")})</>}.{" "}
          <Link href="/" className="text-accent underline">View dashboard</Link>
        </div>
      )}

      {headers.length > 0 && (
        <div className="card space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {FIELDS.map((f) => (
              <div key={f.key}>
                <label className="label">{f.label}{f.required && " *"}</label>
                <select
                  className="input"
                  value={mapping[f.key]}
                  onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })}
                >
                  <option value="">{f.required ? "Select column" : "None"}</option>
                  {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={dayFirst} onChange={(e) => setDayFirst(e.target.checked)} />
            Read slash dates as day/month/year
          </label>
          <div className="max-w-xs">
            <label className="label">Type for new accounts that can&apos;t be recognized</label>
            <select className="input" value={defaultType} onChange={(e) => setDefaultType(e.target.value as AccountType)}>
              {TYPE_ORDER.map((t) => <option key={t} value={t}>{ACCOUNT_TYPES[t].display}</option>)}
            </select>
          </div>

          {rows.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-background text-left text-xs text-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">Account</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 text-right font-medium">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.slice(0, 8).map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-1.5 tabular-nums">{r.date}</td>
                      <td className="px-3 py-1.5">{r.account}</td>
                      <td className="px-3 py-1.5 text-muted">
                        {r.type
                          ? `${ACCOUNT_TYPES[r.type.type].display} · ${subtypeDisplay(r.type.type, r.type.subtype)}`
                          : `${ACCOUNT_TYPES[defaultType].display} · ${subtypeDisplay(defaultType, defaultSubtype(defaultType))}`}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{formatMoneyCents(Math.abs(r.balance), r.currency ?? currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {rows.length} rows across {accountCount} accounts{skipped > 0 && `, ${skipped} skipped (missing or unreadable values)`}
            </p>
            <button className="btn" disabled={rows.length === 0 || pending} onClick={submit}>
              {pending ? "Importing…" : `Import ${rows.length} rows`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
