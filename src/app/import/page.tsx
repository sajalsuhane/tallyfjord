import { getReportingCurrency } from "@/lib/db";
import { ImportForm } from "./ImportForm";

export const dynamic = "force-dynamic";

export default function ImportPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Import balances</h1>
        <p className="mt-1 text-sm text-muted">
          Choose a local file with a date, account name and balance on each row. Include a three-letter currency code
          for foreign accounts. The default for new accounts is {getReportingCurrency()}.
          Review the preview carefully. Matching account names and dates replace existing balances.
        </p>
      </div>
      <pre className="card overflow-x-auto p-4 text-xs text-muted">
{`date,account,balance,type,currency
2026-01-31,Savings,4200.00,Cash,EUR
2026-01-31,Index funds,58300,Investments,JPY
2026-01-31,Card,1250.40,Credit Card,GBP`}
      </pre>
      <ImportForm currency={getReportingCurrency()} />
    </div>
  );
}
