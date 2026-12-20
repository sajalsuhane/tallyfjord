import { type Currency, formatMoney } from "@/lib/format";

export function AccountAmount({ amount, currency, converted, reportingCurrency, className = "" }: {
  amount: number | null; currency: Currency; converted: number | null; reportingCurrency: Currency; className?: string;
}) {
  if (amount === null) return <span className={className}>—</span>;
  return (
    <span className={`tabular-nums ${className}`}>
      {formatMoney(amount, currency)}
      {currency !== reportingCurrency && (
        <span className="block text-xs font-normal text-muted">
          {converted === null ? "Rate needed" : `≈ ${formatMoney(converted, reportingCurrency)}`}
        </span>
      )}
    </span>
  );
}
