import { SummaryPanel } from "./SummaryPanel";
import { getReportingCurrency } from "@/lib/db";
import type { TypeSummary } from "@/lib/queries";

export function AccountSummary({ groups }: { groups: TypeSummary[] }) {
  const rows = (side: TypeSummary["group"]) =>
    groups.filter((g) => g.group === side).map(({ type, display, color, total }) => ({ type, display, color, total }));
  return <SummaryPanel currency={getReportingCurrency()} assets={rows("asset")} liabilities={rows("liability")} />;
}
