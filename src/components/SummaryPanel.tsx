"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/format";

type Row = { type: string; display: string; color: string; total: number };

/** Right-hand "Summary": assets and liabilities by type, as totals or percentages. */
export function SummaryPanel({ assets, liabilities, currency }: { currency: string; assets: Row[]; liabilities: Row[] }) {
  const [mode, setMode] = useState<"totals" | "percent">("totals");

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Summary</h2>
        <div className="flex rounded-lg bg-background p-0.5 text-xs font-medium" role="group" aria-label="Summary display">
          {(["totals", "percent"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={`rounded-md px-2.5 py-1 capitalize ${mode === m ? "bg-surface shadow-sm" : "text-muted"}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <Side title="Assets" rows={assets} mode={mode} currency={currency} />
      <Side title="Liabilities" rows={liabilities} mode={mode} currency={currency} />
    </section>
  );
}

function Side({ title, rows, mode, currency }: { currency: string; title: string; rows: Row[]; mode: "totals" | "percent" }) {
  const total = rows.reduce((s, r) => s + r.total, 0);
  const sorted = [...rows].filter((r) => r.total > 0).sort((a, b) => b.total - a.total);
  return (
    <div className="mt-5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{title}</span>
        <span className="font-semibold tabular-nums">{formatMoney(total, currency)}</span>
      </div>
      <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-background">
        {sorted.map((r) => (
          <div key={r.type} style={{ width: `${(r.total / total) * 100}%`, background: r.color }} title={r.display} />
        ))}
      </div>
      {sorted.length === 0 ? (
        <p className="mt-2 text-xs text-muted">None</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {sorted.map((r) => (
            <li key={r.type} className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ background: r.color }} />
                {r.display}
              </span>
              <span className="tabular-nums text-muted">
                {mode === "totals" ? formatMoney(r.total, currency) : `${((r.total / total) * 100).toFixed(1)}%`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
