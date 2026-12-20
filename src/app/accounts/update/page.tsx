import Link from "next/link";
import { updateAllBalances } from "@/app/actions";
import { ACCOUNT_TYPES, subtypeDisplay } from "@/lib/accountTypes";
import { formatMoney, formatRelativeDate, todayISO } from "@/lib/format";
import { latestGoldPrice } from "@/lib/gold";
import { listAccounts, summarizeByType } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Monthly check-in: enter today's balance for every account in one go, grouped like the Accounts page. */
export default function UpdateBalancesPage() {
  const accounts = listAccounts();
  const groups = summarizeByType(accounts);
  const goldPrice = accounts.some((a) => a.tracking === "gold_grams") ? latestGoldPrice() : undefined;
  if (groups.length === 0) {
    return (
      <p className="card p-6 text-sm text-muted">
        No accounts yet. <Link href="/accounts/new" className="text-accent underline">Add one first.</Link>
      </p>
    );
  }

  return (
    <form action={updateAllBalances} className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Update balances</h1>
          <p className="text-sm text-muted">Blank fields keep their current values. <Link href="/prices" className="text-link">Refresh market prices</Link></p>
        </div>
        <div>
          <label className="label" htmlFor="date">As of</label>
          <input id="date" name="date" type="date" className="input" defaultValue={todayISO()} />
        </div>
      </div>
      {goldPrice !== undefined && (
        <section className="card flex items-center gap-4 px-4 py-3">
          <div className="min-w-0 flex-1">
            <label htmlFor="goldPrice" className="block text-sm font-medium">Gold price</label>
            <p className="text-xs text-muted">
              {goldPrice ? `${formatMoney(goldPrice.inrPerGram, "INR")}/g, ${formatRelativeDate(goldPrice.date)}` : "Not set yet"}
              {" · revalues every gold account"}
            </p>
          </div>
          <span className="text-xs font-medium text-muted">₹/g</span>
          <input id="goldPrice" name="goldPrice" className="input w-36 text-right tabular-nums" inputMode="decimal" placeholder={goldPrice?.inrPerGram.toFixed(0) ?? "0"} />
        </section>
      )}
      {groups.map((g) => (
        <section key={g.type} className="card overflow-hidden">
          <h2 className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-sm font-semibold">
            <span className="size-2.5 rounded-full" style={{ background: ACCOUNT_TYPES[g.type].color }} />
            {g.display}
          </h2>
          <div className="divide-y divide-border">
            {g.accounts.map((a) => {
              if (a.tracking === "market") return (
                <Link key={a.id} href={`/prices?account=${a.id}`} className="flex justify-between gap-4 p-4 text-sm">
                  <span>{a.name}</span><span className="text-link">Edit holdings →</span>
                </Link>
              );
              const gold = a.tracking === "gold_grams";
              const field = `${gold ? "grams" : "balance"}-${a.id}`;
              return (
                <div key={a.id} className="flex items-center gap-4 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={field} className="block truncate text-sm font-medium">{a.name}</label>
                    <p className="truncate text-xs text-muted">
                      {subtypeDisplay(a.type, a.subtype)} ·{" "}
                      {a.balance === null ? "No balance yet" : `${formatMoney(a.balance, a.currency)}, ${formatRelativeDate(a.balanceDate!)}`}
                      {gold && ` · ${a.grams ?? 0} g`}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-muted">{gold ? "grams" : a.currency}</span>
                  <input
                    id={field}
                    name={field}
                    className="input w-36 text-right tabular-nums"
                    inputMode="decimal"
                    placeholder={gold ? String(a.grams ?? 0) : (a.balance?.toFixed(2) ?? "0.00")}
                  />
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <button className="btn w-full">Save all</button>
    </form>
  );
}
