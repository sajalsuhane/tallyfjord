import Link from "next/link";
import { notFound } from "next/navigation";
import {
  addBalance,
  deleteAccount,
  deleteBalance,
  deleteHolding,
  setHolding,
  startGoldTracking,
  stopGoldTracking,
  updateAccount,
} from "@/app/actions";
import { BalanceChart } from "@/components/BalanceChart";
import { Change } from "@/components/Change";
import { ChartControls } from "@/components/ChartControls";
import { CurrencySelect } from "@/components/CurrencySelect";
import { InstitutionAvatar } from "@/components/InstitutionAvatar";
import { TypeSubtypeSelect } from "@/components/TypeSubtypeSelect";
import { ACCOUNT_TYPES, subtypeDisplay } from "@/lib/accountTypes";
import { formatDate, formatMoney, formatMoneyCents, todayISO } from "@/lib/format";
import { latestGoldPrice, listHoldings } from "@/lib/gold";
import { positionsFor } from "@/lib/prices";
import { unitPrice } from "@/lib/market";
import { getAccount, getBalanceHistory, parseRange, RANGES, rangeStart } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AccountPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ range?: string }>;
}) {
  const id = Number((await params).id);
  const range = parseRange((await searchParams).range, "ALL");
  const account = getAccount(id);
  if (!account) notFound();
  const meta = ACCOUNT_TYPES[account.type];
  const history = getBalanceHistory(id);
  const market = account.tracking === "market";
  const isGold = account.tracking === "gold_grams";
  const holdings = isGold ? listHoldings(id) : [];
  const goldPrice = latestGoldPrice();

  // Same carry-forward rule as the net worth chart: anchor at the range start, extend to today.
  const start = rangeStart(range);
  const before = start ? history.filter((h) => h.date < start).at(-1) : undefined;
  const inRange = history.filter((h) => !start || h.date >= start);
  const points = [...(before ? [{ date: start!, value: before.amount }] : []), ...inRange.map((h) => ({ date: h.date, value: h.amount }))];
  if (points.length && points.at(-1)!.date < todayISO()) points.push({ ...points.at(-1)!, date: todayISO() });

  return (
    <div className="space-y-6">
      <Link href="/accounts" className="text-sm text-muted hover:text-foreground">← Accounts</Link>

      <section className="card p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <InstitutionAvatar name={account.institution ?? account.name} color={meta.color} />
            <div>
              <h1 className="text-xl font-semibold tracking-tight">{account.name}</h1>
              <p className="text-sm text-muted">
                {[account.institution, meta.display, subtypeDisplay(account.type, account.subtype)].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <ChartControls
            controls={[{ param: "range", value: range, options: Object.entries(RANGES).map(([value, label]) => ({ value, label })), ariaLabel: "Timeframe" }]}
          />
        </div>
        <p className="mt-5 text-3xl font-semibold tabular-nums">
          {account.balance === null ? "—" : formatMoneyCents(account.balance, account.currency)}
          {account.currency !== account.reportingCurrency && account.balance !== null && (
            <span className="ml-2 text-base font-normal text-muted">{account.convertedBalance === null ? "Rate needed" : `≈ ${formatMoney(account.convertedBalance, account.reportingCurrency)}`}</span>
          )}
        </p>
        {isGold && (
          <p className="text-sm text-muted">
            {account.grams ?? 0} g ×{" "}
            {goldPrice ? `${formatMoney(goldPrice.inrPerGram, "INR")}/g (price from ${formatDate(goldPrice.date)})` : "no gold price yet"}
            {" · "}
            <Link href="/prices" className="text-link">Refresh gold price</Link>
          </p>
        )}
        {points.length > 1 && (
          <Change
            current={points.at(-1)!.value}
            start={points[0].value}
            invert={meta.group === "liability"}
            label={`${RANGES[range].toLowerCase()} change`}
            className="text-sm"
            currency={account.currency}
          />
        )}
        <div className="mt-6">
          <BalanceChart data={points} color={meta.color} height={220} currency={account.currency} />
        </div>
      </section>

      {!isGold && meta.group === "asset" && (
        <section className="card space-y-4 p-5">
          <div className="page-header">
            <h2 className="font-semibold">{market ? "Holdings" : "Track investments by quantity"}</h2>
            <Link className="text-link text-sm" href={`/prices?account=${id}`}>{market ? "Edit holdings" : "Set up market prices"} →</Link>
          </div>
          {market && <ul className="divide-y divide-border text-sm">
            {positionsFor(id).map((p) => (
              <li className="flex flex-wrap justify-between gap-2 py-2" key={p.source + p.symbol}>
                <span>{p.name} · {p.symbol}</span>
                <span className="text-muted">{p.units} × {unitPrice(p)} · {formatDate(p.date)}</span>
              </li>
            ))}
          </ul>}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {isGold ? (
          <section className="card overflow-hidden">
            <h2 className="border-b border-border px-5 py-3 font-semibold">Weight history</h2>
            {holdings.length === 0 ? (
              <p className="p-5 text-sm text-muted">No weight recorded yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {[...holdings].reverse().map((h) => (
                  <li key={h.date} className="flex items-center justify-between px-5 py-2.5 text-sm">
                    <span>{formatDate(h.date)}</span>
                    <span className="flex items-center gap-4">
                      <span className="tabular-nums">{h.grams} g</span>
                      <form action={deleteHolding.bind(null, id, h.date)}>
                        <button className="text-xs text-muted hover:text-negative" aria-label={`Delete weight for ${h.date}`}>Delete</button>
                      </form>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-border px-5 py-3 text-xs text-muted">
              Value is recalculated as grams × gold price whenever either changes, so the chart follows the gold price.
            </p>
          </section>
        ) : (
        <section className="card overflow-hidden">
          <h2 className="border-b border-border px-5 py-3 font-semibold">Balance history</h2>
          {history.length === 0 ? (
            <p className="p-5 text-sm text-muted">No entries yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {[...history].reverse().map((h) => (
                <li key={h.date} className="flex items-center justify-between px-5 py-2.5 text-sm">
                  <span>{formatDate(h.date)}</span>
                  <span className="flex items-center gap-4">
                    <span className="tabular-nums">{formatMoneyCents(h.amount, account.currency)}</span>
                    <form action={deleteBalance.bind(null, id, h.date)}>
                      <button className="text-xs text-muted hover:text-negative" aria-label={`Delete entry for ${h.date}`}>Delete</button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        )}

        <aside className="space-y-6">
          {isGold ? (
            <form action={setHolding.bind(null, id)} className="card space-y-3 p-5">
              <h2 className="font-semibold">Update grams</h2>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label" htmlFor="grams">Grams held</label>
                  <input id="grams" name="grams" className="input" inputMode="decimal" required placeholder={String(account.grams ?? 0)} />
                </div>
                <div>
                  <label className="label" htmlFor="date">Date</label>
                  <input id="date" name="date" type="date" className="input" defaultValue={todayISO()} />
                </div>
              </div>
              <p className="text-xs text-muted">Enter the total weight you currently hold.</p>
              <button className="btn w-full">Save</button>
            </form>
          ) : (
          market ? (
            <section className="card space-y-3 p-5">
              <h2 className="font-semibold">Market valuation</h2>
              <p className="text-sm text-muted">Update quantities after each trade. Refresh prices to record the latest total.</p>
              <Link className="btn w-full" href="/prices">Refresh prices</Link>
            </section>
          ) : <form action={addBalance.bind(null, id)} className="card space-y-3 p-5">
            <h2 className="font-semibold">Update balance</h2>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label" htmlFor="balance">Balance ({account.currency})</label>
                <input id="balance" name="balance" className="input" inputMode="decimal" required placeholder="0.00" />
              </div>
              <div>
                <label className="label" htmlFor="date">Date</label>
                <input id="date" name="date" type="date" className="input" defaultValue={todayISO()} />
              </div>
            </div>
            <p className="text-xs text-muted">A balance on a date that already has one replaces it.</p>
            <button className="btn w-full">Save</button>
          </form>
          )}

          <form action={updateAccount.bind(null, id)} className="card space-y-3 p-5">
            <h2 className="font-semibold">Edit account</h2>
            <div>
              <label className="label" htmlFor="edit-name">Name</label>
              <input id="edit-name" name="name" className="input" defaultValue={account.name} required />
            </div>
            <TypeSubtypeSelect assetsOnly={market || isGold} defaultType={account.type} defaultSub={account.subtype} />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label" htmlFor="edit-inst">Institution</label>
                <input id="edit-inst" name="institution" className="input" defaultValue={account.institution ?? ""} />
              </div>
              <CurrencySelect disabled={market} defaultValue={account.currency} />
            </div>
            <p className="text-xs text-muted">
              {market ? "To change currency, stop market tracking first." : isGold ? "Gold values are recalculated in the new currency." : "Changing currency relabels every existing amount without conversion."}
            </p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="includeInNetWorth" defaultChecked={account.includeInNetWorth} className="size-4 accent-accent" />
              Include in net worth
            </label>
            <button className="btn-ghost w-full">Save changes</button>
          </form>

          {isGold ? (
            <form action={stopGoldTracking.bind(null, id)}>
              <button className="w-full text-sm text-muted hover:text-foreground">Stop tracking by weight (keep current values)</button>
            </form>
          ) : (
            !market && meta.group === "asset" && (
              <form action={startGoldTracking.bind(null, id)} className="card space-y-3 p-5">
                <div>
                  <h2 className="font-semibold">Track gold by weight</h2>
                  <p className="mt-1 text-xs text-muted">
                    Record grams instead of a value. The value becomes grams × the gold price from Settings, and existing balances are
                    replaced.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="label" htmlFor="track-grams">Grams held</label>
                    <input id="track-grams" name="grams" className="input" inputMode="decimal" required placeholder="0" />
                  </div>
                  <div>
                    <label className="label" htmlFor="track-date">Since</label>
                    <input id="track-date" name="date" type="date" className="input" defaultValue={todayISO()} />
                  </div>
                </div>
                <button className="btn-ghost w-full">Track in grams</button>
              </form>
            )
          )}

          <details className="px-2 text-sm">
            <summary className="text-muted">Delete account</summary>
            <form action={deleteAccount.bind(null, id)} className="mt-3 space-y-3">
              <p>This permanently removes this account, its holdings and all balances.</p>
              <button className="btn-ghost w-full text-negative">Delete account and history</button>
            </form>
          </details>
        </aside>
      </div>
    </div>
  );
}
