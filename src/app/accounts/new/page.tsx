import Link from "next/link";
import { NewAccountForm } from "@/components/AccountAmountFields";
import { CurrencySelect } from "@/components/CurrencySelect";
import { Icon } from "@/components/Icon";
import { getReportingCurrency } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NewAccountPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const market = (await searchParams).mode === "market";
  const reportingCurrency = getReportingCurrency();

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Link href="/accounts" className="text-link inline-flex items-center gap-2 text-sm"><Icon name="back" className="size-4" /> Accounts</Link>
      <div>
        <h1 className="page-title">Add an account</h1>
        <p className="mt-2 text-sm text-muted">
          Use a nickname and the account’s own currency. Your totals will appear in{" "}
          <Link href="/settings" className="text-link">{reportingCurrency}</Link>.
        </p>
      </div>
      <NewAccountForm key={String(market)} market={market} reportingCurrency={reportingCurrency}
        currencyField={<CurrencySelect defaultValue={reportingCurrency} />} />
      <p className="flex items-center justify-center gap-2 text-xs text-muted">
        <Icon name="local" className="size-4" />
        Saved locally. No bank sign-in required.
      </p>
    </div>
  );
}
