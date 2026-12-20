import Link from "next/link";
import { AccountSummary } from "@/components/AccountSummary";
import { Icon } from "@/components/Icon";
import { InstitutionAvatar } from "@/components/InstitutionAvatar";
import { NetWorthChartCard } from "@/components/NetWorthChartCard";
import { Welcome } from "@/components/Welcome";
import { ACCOUNT_TYPES } from "@/lib/accountTypes";
import { getReportingCurrency } from "@/lib/db";
import { formatDate, formatMoney, formatRelativeDate, todayISO } from "@/lib/format";
import { priceStatus } from "@/lib/prices";
import { listAccounts, parseFilter, parseRange, summarizeByType } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string; chart?: string }> }) {
  const params = await searchParams;
  const range = parseRange(params.range, "1Y");
  const filter = parseFilter(params.chart);
  const accounts = listAccounts(range);
  if (!accounts.length) return <Welcome />;

  const groups = summarizeByType(accounts);
  const manual = accounts
    .filter((a) => a.tracking !== "market")
    .sort((a, b) => (a.balanceDate ?? "").localeCompare(b.balanceDate ?? ""))
    .slice(0, 5);
  const { report } = priceStatus();

  return (
    <div className="space-y-6">
      <header className="page-header">
        <div>
          <p className="eyebrow mb-1">{formatDate(todayISO(), { weekday: "long", day: "numeric", month: "short", year: "numeric" })}</p>
          <h1 className="page-title">Dashboard</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/prices" className="btn-ghost"><Icon name="update" className="size-4" /> Refresh prices</Link>
          <Link href="/accounts/new" className="btn"><Icon name="add" className="size-4" /> Add account</Link>
        </div>
      </header>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <NetWorthChartCard range={range} filter={filter} typesPresent={new Set(groups.map((g) => g.type))} height={280} />

          {manual.length > 0 && (
            <section className="card overflow-hidden">
              <div className="page-header border-b border-border px-5 py-4">
                <h2 className="font-semibold">Balance check-in</h2>
                <Link href="/accounts/update" className="text-link text-sm">Update balances →</Link>
              </div>
              <ul className="divide-y divide-border">
                {manual.map((a) => (
                  <li key={a.id}>
                    <Link href={`/accounts/${a.id}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-background">
                      <InstitutionAvatar name={a.institution ?? a.name} color={ACCOUNT_TYPES[a.type].color} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{a.name}</p>
                        <p className="mt-0.5 text-xs text-muted">{a.balanceDate ? `Updated ${formatRelativeDate(a.balanceDate)}` : "No balance yet"}</p>
                      </div>
                      <span className="max-w-1/2 text-right font-semibold tabular-nums wrap-anywhere">
                        {a.balance === null ? "—" : formatMoney(a.balance, a.currency)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="min-w-0 space-y-5">
          <AccountSummary groups={groups} />
          <section className="card space-y-4 p-5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted">Display currency</span>
              <Link href="/settings" className="text-link">{getReportingCurrency()}</Link>
            </div>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted">Accounts</span>
              <Link href="/accounts" className="text-link">View all ({accounts.length})</Link>
            </div>
            <div className="border-t border-border pt-4">
              <Link href="/prices" className="text-link text-sm">Market prices →</Link>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {report
                  ? `Checked ${new Date(report.checked).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.`
                  : "Set up quotes for investments, metals and exchange rates."}
                {!!report?.warnings.length && <span className="block text-negative">Review the latest price check.</span>}
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
