"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { type Currency, formatDate, formatMoneyCents, parseAmount } from "@/lib/format";
import { METALS, type Position, positionTotal, type Quote, type Source, SOURCES, unitPrice } from "@/lib/market";
import { lookupPrice, saveMarketAccount } from "./actions";

type Props = {
  id: number;
  currency: Currency;
  subtype: string;
  initial: Position[];
  rates: Record<string, number>;
  hint: { query: string; units: number; date: string } | null;
};

export function HoldingsEditor({ id, currency, subtype, initial, rates, hint }: Props) {
  const [items, setItems] = useState(initial.map((p) => ({ ...p, amount: String(p.units) })));
  const [source, setSource] = useState<Source>(currency !== "INR" ? "ticker" :
    subtype === "mutual_fund" ? "mf" : subtype === "pension" ? "nps" : "ticker");
  const [query, setQuery] = useState(hint?.query ?? "");
  const [choices, setChoices] = useState<Quote[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, start] = useTransition();
  // Show current server prices after a refresh while retaining unsaved quantity edits.
  const prepared = items.map((p) => {
    const latest = initial.find((q) => q.source === p.source && q.symbol === p.symbol);
    return { ...p, ...latest, units: parseAmount(p.amount) ?? 0 };
  });
  const total = positionTotal(prepared, currency, rates);
  const isFund = source === "mf" || source === "nps";

  function reset() {
    setNotice("");
    setChoices([]);
    setError("");
  }

  function lookup() {
    reset();
    start(async () => {
      const result = await lookupPrice({ source, symbol: source === "cash" ? currency : query }, currency);
      setChoices(result.quotes);
      setError(result.error ?? "");
    });
  }

  function save() {
    reset();
    start(async () => {
      const result = await saveMarketAccount(id, prepared.map(({ source, symbol, units }) => ({ source, symbol, units })));
      if (result.error) setError(result.error);
      else setNotice(result.updated ? "Saved holdings and today’s balance." : "Holdings saved. Today’s manual balance takes priority.");
    });
  }

  return (
    <div className="space-y-5">
      <form onSubmit={(e) => { e.preventDefault(); lookup(); }} className="space-y-3">
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <label>
            <span className="label">Investment</span>
            <select className="input" value={source} disabled={pending} onChange={(e) => {
              const next = e.target.value as Source;
              reset();
              setSource(next);
              setQuery(next === "metal" ? "XAU" : "");
            }}>
              {Object.entries(SOURCES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {source === "metal" ? (
            <label>
              <span className="label">Metal</span>
              <select className="input" disabled={pending} value={query} onChange={(e) => { reset(); setQuery(e.target.value); }}>
                {Object.entries(METALS).map(([symbol, name]) => <option key={symbol} value={symbol}>{name}</option>)}
              </select>
            </label>
          ) : source === "cash" ? <p className="py-2 text-sm">Cash in {currency}</p> : (
            <label>
              <span className="label">{isFund ? "Scheme name or public code" : "Ticker with exchange suffix if needed"}</span>
              <input required maxLength={150} disabled={pending} className="input" value={query} autoComplete="off"
                onChange={(e) => { reset(); setQuery(e.target.value); }}
                placeholder={isFund ? "Search by scheme name" : "VOO, VTSAX, SHOP.TO, BTC-USD"} />
            </label>
          )}
          <button className="btn-ghost" disabled={pending}>{isFund ? "Search funds" : source === "cash" ? "Show cash" : "Get price"}</button>
        </div>
        {hint && !items.length && isFund && (
          <p className="notice text-sm">The local tracker recorded {hint.units} units on {hint.date}. Check the scheme, plan and current units before saving.</p>
        )}
        <p className="text-xs text-muted">
          {isFund ? "Search runs locally against the public NAV list. Never enter a private folio number." :
            source === "ticker" ? "Yahoo Finance receives the ticker. Prices can be delayed. Use the exact listing for your exchange." :
            source === "metal" ? "Frankfurter provides daily metal reference prices per troy ounce. We convert them to grams." :
            "Include any uninvested cash held in this account."}
        </p>
      </form>

      {choices.length > 0 && (
        <ul className="max-h-72 divide-y divide-border overflow-auto rounded-xl border border-border">
          {choices.map((q) => {
            const duplicate = items.some((p) => p.source === q.source && p.symbol === q.symbol);
            return (
              <li key={q.symbol} className="flex items-center justify-between gap-3 p-3 text-sm">
                <div>
                  <p className="font-medium">{q.name}</p>
                  {q.source !== "cash" && <p className="text-xs text-muted">{q.symbol} · {unitPrice(q)} {q.currency} · {formatDate(q.date)}</p>}
                </div>
                <button type="button" disabled={duplicate} className="btn-ghost shrink-0" onClick={() => {
                  const amount = hint && isFund && !items.length ? String(hint.units) : "";
                  setItems([...items, { ...q, units: 0, amount }]);
                  reset();
                  if (source !== "metal") setQuery("");
                }}>{duplicate ? "Added" : "Add"}</button>
              </li>
            );
          })}
        </ul>
      )}
      {items.length > 0 && (
        <div className="space-y-3">
          <ul className="divide-y divide-border border-y border-border">
            {prepared.map((p, i) => (
              <li key={p.source + p.symbol} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <div className="min-w-36 flex-1">
                  <p className="font-medium">{p.name}</p>
                  {p.source !== "cash" && <p className="text-xs text-muted">{p.symbol} · {unitPrice(p)} {p.currency} · {formatDate(p.date)}</p>}
                </div>
                <label className="w-32">
                  <span className="label">{p.source === "metal" ? "Grams" : p.source === "cash" ? currency : "Units held"}</span>
                  <input className="input tabular-nums" value={p.amount} inputMode="decimal" placeholder="0" disabled={pending}
                    aria-label={`${p.symbol} quantity`}
                    onChange={(e) => { setNotice(""); setItems(items.map((item, j) => j === i ? { ...item, amount: e.target.value } : item)); }} />
                  {prepared[i].units > 0 && <span className="mt-1 block text-xs text-muted">{prepared[i].units} {p.source === "metal" ? "g" : p.source === "cash" ? currency : "units"}</span>}
                </label>
                <button disabled={pending} onClick={() => { reset(); setItems(items.filter((_, j) => j !== i)); }}
                  className="text-xs text-muted hover:text-negative" aria-label={`Remove ${p.name}`}>Remove</button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="label">Estimated account value</p>
              <strong className="tabular-nums">{Number.isFinite(total) ? formatMoneyCents(total, currency) : "Exchange rate needed"}</strong>
            </div>
            <button disabled={pending || prepared.some((p) => !(p.units > 0))} className="btn" onClick={save}>Save holdings</button>
          </div>
          <p className="text-xs text-muted">
            Include every holding. Saving looks up current prices and any missing exchange rates, then records the total for today.
            Earlier balances and today’s manual entry stay intact.
          </p>
        </div>
      )}
      <div role="status" aria-live="polite" className="text-sm">
        {pending && "Checking prices…"}
        {error && <span className="text-negative">{error}</span>}
        {notice && <span className="text-positive">{notice} <Link className="text-link" href={`/accounts/${id}`}>View account →</Link></span>}
      </div>
    </div>
  );
}
