import Link from "next/link";
import { getReportingCurrency, missingCurrencies } from "@/lib/db";
import { BalanceChart } from "@/components/BalanceChart";
import { Change } from "@/components/Change";
import { ChartControls } from "@/components/ChartControls";
import { ACCOUNT_TYPES, groupOf, TYPE_ORDER } from "@/lib/accountTypes";
import { formatMoney } from "@/lib/format";
import { getSeries, RANGES, type Range, type SeriesFilter } from "@/lib/queries";

const FILTER_LABELS: Record<string, string> = { net_worth: "Net worth", asset: "Assets", liability: "Liabilities" };

function filterColor(filter: SeriesFilter, value: number) {
  if (filter === "asset") return "#22c55e";
  if (filter === "liability") return "#f43f5e";
  if (filter in ACCOUNT_TYPES) return ACCOUNT_TYPES[filter as keyof typeof ACCOUNT_TYPES].color;
  return value >= 0 ? "#059669" : "#dc2626";
}

/** Net worth performance chart: headline value, change over the range, and filter/timeframe pickers. */
export function NetWorthChartCard({ range, filter, typesPresent, height = 260 }: {
  range: Range;
  filter: SeriesFilter;
  typesPresent: Set<string>;
  height?: number;
}) {
  const currency = getReportingCurrency();
  const missing = missingCurrencies(true);
  const series = getSeries(range, filter);
  const current = series.at(-1)?.value ?? 0;
  const start = series[0]?.value ?? current;
  const invert = filter === "liability" || (filter in ACCOUNT_TYPES && groupOf(filter as keyof typeof ACCOUNT_TYPES) === "liability");

  const filterOptions = [
    ...Object.entries(FILTER_LABELS).map(([value, label]) => ({ value, label })),
    ...TYPE_ORDER.filter((t) => typesPresent.has(t)).map((t) => ({ value: t, label: ACCOUNT_TYPES[t].display })),
  ];

  return (
    <section className="card p-5 md:p-6">
      {missing.length > 0 && (
        <p role="alert" className="notice mb-4">
          Totals are incomplete. Conversion needs {missing.join(", ")}.
          {" "}<Link href="/prices" className="text-link">Refresh rates</Link> or <Link href="/settings" className="text-link">enter rates manually</Link>.
        </p>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted uppercase">{FILTER_LABELS[filter] ?? ACCOUNT_TYPES[filter as keyof typeof ACCOUNT_TYPES].display}</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] md:text-4xl">{formatMoney(current, currency)}</p>
          <Change currency={currency} current={current} start={start} invert={invert} label={`${RANGES[range].toLowerCase()} change`} className="mt-1 block text-sm" />
        </div>
        <ChartControls
          controls={[
            { param: "chart", value: filter, options: filterOptions, ariaLabel: "Chart" },
            { param: "range", value: range, options: Object.entries(RANGES).map(([value, label]) => ({ value, label })), ariaLabel: "Timeframe" },
          ]}
        />
      </div>
      <div className="mt-6">
        <BalanceChart currency={currency} data={series} color={filterColor(filter, current)} height={height} />
      </div>
    </section>
  );
}
