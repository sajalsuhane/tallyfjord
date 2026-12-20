import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { groupOf } from "@/lib/accountTypes";
import { fxRateMap, neededCurrencies } from "@/lib/db";
import { formatDate, formatMoneyCents } from "@/lib/format";
import { latestGoldPrice } from "@/lib/gold";
import { legacyHint } from "@/lib/legacy";
import { unitPrice } from "@/lib/market";
import { positionsFor, priceOptions, priceStatus } from "@/lib/prices";
import { listAccounts } from "@/lib/queries";
import { HoldingsEditor } from "./HoldingsEditor";
import { refreshPrices, stopMarketAccount } from "./actions";

export const dynamic = "force-dynamic";

export default async function PricesPage({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const id = Number((await searchParams).account);
  const accounts = listAccounts();
  const eligible = accounts.filter((a) => groupOf(a.type) === "asset" && a.tracking !== "gold_grams");
  const selected = eligible.find((a) => a.id === id);
  const linked = eligible.filter((a) => a.tracking === "market");
  const options = priceOptions();
  const { report, goldDate } = priceStatus();
  const gold = latestGoldPrice();
  const currencies = neededCurrencies();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="page-header">
        <div>
          <h1 className="page-title">Market prices</h1>
          <p className="mt-1 text-sm text-muted">Update account values from the quantities you own.</p>
        </div>
        <Link className="btn-ghost" href="/accounts/new?mode=market">+ New investment account</Link>
      </header>

      {selected && (
        <section className="card space-y-4 p-5 sm:p-6">
          <div className="page-header">
            <div>
              <p className="eyebrow">Holdings · {selected.currency}</p>
              <h2 className="mt-1 text-xl font-semibold">{selected.name}</h2>
            </div>
            <Link href="/prices" className="text-link text-sm">Close editor</Link>
          </div>
          <HoldingsEditor key={selected.id} id={selected.id} currency={selected.currency} subtype={selected.subtype}
            initial={positionsFor(selected.id)} hint={legacyHint(selected)} rates={Object.fromEntries(fxRateMap())} />
          {selected.tracking === "market" && (
            <details className="text-sm">
              <summary className="text-muted">Stop tracking prices</summary>
              <form action={stopMarketAccount.bind(null, selected.id)} className="mt-3 space-y-3">
                <p>This removes the list of holdings. All saved balances stay in your history.</p>
                <button className="btn-ghost">Switch to manual balances</button>
              </form>
            </details>
          )}
        </section>
      )}

      <section className="card space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Refresh prices</h2>
          <p className="mt-1 text-sm text-muted">Refresh all linked accounts and the reference prices you select below.</p>
        </div>
        <form action={refreshPrices} className="space-y-4 text-sm">
          <label className="flex items-start gap-3">
            <input className="mt-0.5 size-4 shrink-0 accent-accent" type="checkbox" name="fx" defaultChecked={options.fx} />
            <span>Exchange rates {currencies.length > 0 && <span className="text-muted">· {currencies.join(", ")} per USD</span>}</span>
          </label>
          <label className="flex items-start gap-3">
            <input className="mt-0.5 size-4 shrink-0 accent-accent" type="checkbox" name="gold" defaultChecked={options.gold} />
            <span>Shared 24K gold price for weight tracking · INR per gram
              {gold && <span className="block text-xs text-muted">{formatMoneyCents(gold.inrPerGram, "INR")}/g · {formatDate(goldDate ?? gold.date)}</span>}
            </span>
          </label>
          <label className="flex items-start gap-3">
            <input className="mt-0.5 size-4 shrink-0 accent-accent" type="checkbox" name="automatic" defaultChecked={options.automatic} />
            Check hourly while this app is open and visible
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <SubmitButton label="Save and refresh prices" busy="Refreshing…" />
            <Link className="text-link" href="/settings">Manual rates</Link>
          </div>
        </form>
        {report && (
          <div className="notice" role="status">
            <p className="font-medium text-foreground">Last check · {new Date(report.checked).toLocaleString("en-GB")} · {report.updated} updated</p>
            {report.warnings.map((w, i) => <p key={i} className="mt-1">{w}</p>)}
          </div>
        )}
        <p className="text-xs leading-relaxed text-muted">
          Quotes may be delayed. A missing quote leaves that account’s saved balance unchanged.
          Yahoo Finance receives tickers, Frankfurter receives currency or metal pairs, and AMFI and NPSNAV supply public fund lists.
          Quantities, balances and account names stay on this computer.
        </p>
      </section>

      <section className="card divide-y divide-border">
        <div className="space-y-3 p-5">
          <h2 className="font-semibold">Linked accounts · {linked.length}</h2>
          {eligible.length > 0 ? (
            <form action="/prices" className="flex flex-wrap items-end gap-3">
              <label className="min-w-0 flex-1 basis-52">
                <span className="label">Choose an asset account</span>
                <select name="account" defaultValue={selected?.id} className="input">
                  {eligible.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}
                </select>
              </label>
              <button className="btn-ghost">Set up holdings</button>
            </form>
          ) : <p className="text-sm text-muted">Add an investment account to track ETFs, funds, precious metals or shares.</p>}
        </div>
        {linked.map((a) => (
          <div className="space-y-2 p-5 text-sm" key={a.id}>
            <div className="flex flex-wrap justify-between gap-2">
              <Link href={`/accounts/${a.id}`} className="font-semibold">{a.name}</Link>
              <Link className="text-link" href={`/prices?account=${a.id}`}>Edit holdings</Link>
            </div>
            {positionsFor(a.id).map((p) => (
              <div className="flex flex-wrap justify-between gap-x-3 text-muted" key={p.source + p.symbol}>
                <span>{p.symbol} · {p.name}</span>
                <span className="tabular-nums">{p.units} × {unitPrice(p)} · {formatDate(p.date)}</span>
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
