import Link from "next/link";
import { deleteGoldPrice, setGoldPrice, updateExchangeRate, updateReportingCurrency } from "@/app/actions";
import { CurrencySelect } from "@/components/CurrencySelect";
import { getReportingCurrency, listFxRates, missingCurrencies } from "@/lib/db";
import { CURRENCY_CODES, currencyLabel, formatDate, formatMoneyCents, todayISO } from "@/lib/format";
import { listGoldPrices } from "@/lib/gold";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const currency = getReportingCurrency();
  const rates = listFxRates();
  const missing = missingCurrencies();
  const gold = listGoldPrices().reverse();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="page-header">
        <h1 className="page-title">Settings</h1>
        <Link className="btn-ghost" href="/prices">Market prices →</Link>
      </header>
      <section className="card space-y-4 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Display currency · {currency}</h2>
        <p className="text-sm text-muted">
          Totals and charts use this currency. Your accounts keep their original amounts and currencies.
        </p>
        <form action={updateReportingCurrency} className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <CurrencySelect key={currency} defaultValue={currency} label="Show my net worth in" />
          <button className="btn">Save currency</button>
        </form>
      </section>

      <section className="card space-y-4 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Exchange rates</h2>
        <p className="text-sm text-muted">
          We convert through USD using the latest saved rates for all dates. Single-currency tracking works offline.
          {" "}<Link className="text-link" href="/prices">Refresh rates online</Link>
        </p>
        {missing.length > 0 && <p role="alert" className="notice">Rates needed to include all accounts · {missing.join(", ")}</p>}
        {rates.length > 0 && <ul className="divide-y divide-border text-sm">
          {rates.map((r) => (
            <li key={r.currency} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="font-medium tabular-nums">1 USD = {r.rate} {r.currency}</span>
              <span className="text-xs text-muted">{r.origin === "manual" ? "Manual" : "Frankfurter"} · {r.date ? formatDate(r.date) : "Undated"}</span>
            </li>
          ))}
        </ul>}
        <form action={updateExchangeRate} className="grid items-end gap-3 sm:grid-cols-[1.5fr_1fr_auto]">
          <label className="min-w-0">
            <span className="label">Currency to price</span>
            <select name="currency" className="input" key={missing.join()} defaultValue={missing[0] ?? (currency === "USD" ? "EUR" : currency)}>
              {CURRENCY_CODES.filter((c) => c !== "USD").map((c) => <option key={c} value={c}>{currencyLabel(c)}</option>)}
            </select>
          </label>
          <label className="min-w-0">
            <span className="label">Units per USD</span>
            <input name="rate" className="input" required type="number" min="0.000000000001" step="any" placeholder="0.00" />
          </label>
          <button className="btn-ghost">Save rate</button>
        </form>
        <p className="text-xs text-muted">Saving a manual rate pauses online exchange rate updates until you reselect them on Market prices.</p>
      </section>

      <section className="card space-y-4 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Local data</h2>
        <p className="text-sm text-muted">
          A SQLite backup includes all accounts, balances, settings and holdings. Store it privately. A CSV contains balance history only.
        </p>
        <div className="flex flex-wrap gap-2">
          <a className="btn" href="/api/backup">Download backup</a>
          <a className="btn-ghost" href="/api/export">Export CSV</a>
          <Link className="btn-ghost" href="/import">Import CSV</Link>
        </div>
      </section>

      <details className="card space-y-4 p-5 sm:p-6">
        <summary className="font-semibold">Shared gold price {gold[0] && `· ${formatMoneyCents(gold[0].inrPerGram, "INR")}/g`}</summary>
        <p className="text-sm text-muted">
          Weight tracking uses one INR price per gram across all gold accounts. Saving a price pauses online gold updates.
          To track a metal directly in another currency, add a precious metal under <Link className="text-link" href="/prices">Market prices</Link>.
        </p>
        <form action={setGoldPrice} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <label className="min-w-0"><span className="label">INR per gram</span>
            <input name="goldPrice" className="input" type="number" step="any" min="0.000001" required />
          </label>
          <label className="min-w-0"><span className="label">As of</span>
            <input name="date" type="date" className="input" required defaultValue={todayISO()} />
          </label>
          <button className="btn-ghost">Save price</button>
        </form>
        <ul className="max-h-64 divide-y divide-border overflow-auto">
          {gold.map((p) => (
            <li key={p.date} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{formatDate(p.date)}</span>
              <span className="tabular-nums">{formatMoneyCents(p.inrPerGram, "INR")}/g</span>
              <form action={deleteGoldPrice.bind(null, p.date)}>
                <button className="text-xs text-muted hover:text-negative" aria-label={`Delete price for ${p.date}`}>Delete</button>
              </form>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
