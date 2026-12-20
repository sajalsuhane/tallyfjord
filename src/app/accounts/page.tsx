import Link from "next/link";
import { AccountAmount } from "@/components/AccountAmount";
import { AccountSummary } from "@/components/AccountSummary";
import { Change } from "@/components/Change";
import { Icon } from "@/components/Icon";
import { InstitutionAvatar } from "@/components/InstitutionAvatar";
import { NetWorthChartCard } from "@/components/NetWorthChartCard";
import { Welcome } from "@/components/Welcome";
import { subtypeDisplay } from "@/lib/accountTypes";
import { getReportingCurrency } from "@/lib/db";
import { formatMoney, formatRelativeDate } from "@/lib/format";
import { listAccounts, parseFilter, parseRange, RANGES, summarizeByType } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ range?: string; chart?: string }> }) {
  const params = await searchParams;
  const range = parseRange(params.range);
  const filter = parseFilter(params.chart);
  const accounts = listAccounts(range);
  if (!accounts.length) return <Welcome />;

  const groups = summarizeByType(accounts);
  const currency = getReportingCurrency();

  return (
    <div className="space-y-6">
      <header className="page-header">
        <div>
          <h1 className="page-title">Accounts</h1>
          <p className="mt-1 text-sm text-muted">
            Totals in <Link href="/settings" className="text-link">{currency}</Link> ·{" "}
            <Link href="/prices" className="text-link">Refresh prices</Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export" className="btn-ghost"><Icon name="export" className="size-4" />Export</a>
          <Link href="/accounts/update" className="btn-ghost">Update balances</Link>
          <Link href="/accounts/new" className="btn"><Icon name="add" className="size-4" />Add account</Link>
        </div>
      </header>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <NetWorthChartCard range={range} filter={filter} typesPresent={new Set(groups.map((g) => g.type))} />

          {groups.map((g) => (
            <details key={g.type} open className="card group overflow-hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 hover:bg-background sm:px-5">
                <div className="flex min-w-0 items-center gap-2">
                  <Icon name="down" className="size-4 shrink-0 -rotate-90 text-muted transition-transform group-open:rotate-0" />
                  <div>
                    <span className="font-semibold">{g.display}</span>
                    <span className="ml-2 text-xs text-muted">{g.group === "liability" ? "Owed" : "Owned"}</span>
                    <Change currency={currency} current={g.total} start={g.startTotal} invert={g.group === "liability"}
                      label={`${RANGES[range].toLowerCase()} change`} className="mt-0.5 block text-xs" />
                  </div>
                </div>
                <span className="max-w-1/2 text-right font-semibold tabular-nums wrap-anywhere">{formatMoney(g.total, currency)}</span>
              </summary>

              <ul className="divide-y divide-border border-t border-border">
                {g.accounts.map((a) => (
                  <li key={a.id}>
                    <Link href={`/accounts/${a.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-background sm:px-5">
                      <InstitutionAvatar name={a.institution ?? a.name} color={g.color} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{a.name}</p>
                        <p className="mt-0.5 text-xs text-muted wrap-anywhere">
                          {[!a.includeInNetWorth && "Excluded", a.tracking === "market" && "Market prices",
                            a.tracking === "gold_grams" && `${a.grams ?? 0} g`, a.currency, subtypeDisplay(a.type, a.subtype),
                            a.institution].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <div className="max-w-1/2 text-right wrap-anywhere">
                        <AccountAmount amount={a.balance} currency={a.currency} converted={a.convertedBalance}
                          reportingCurrency={a.reportingCurrency} className="block text-sm font-semibold" />
                        <p className="mt-0.5 text-xs text-muted">{a.balanceDate ? formatRelativeDate(a.balanceDate) : "No balance"}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
        <div className="min-w-0 md:sticky md:top-8 md:self-start">
          <AccountSummary groups={groups} />
        </div>
      </div>
    </div>
  );
}
