import { type Currency, formatMoney, formatPercent } from "@/lib/format";

/**
 * "↑ $1,234 (2.1%)" with good/bad coloring. For liabilities a decrease is good,
 * so pass invert to flip the color (the arrow still shows the real direction).
 */
export function Change({ current, start, invert = false, label, className = "", currency = "USD" }: {
  current: number;
  start: number;
  invert?: boolean;
  label?: string;
  className?: string;
  currency?: Currency;
}) {
  const delta = current - start;
  const pct = start !== 0 ? delta / Math.abs(start) : 0;
  const good = invert ? delta <= 0 : delta >= 0;
  const color = delta === 0 ? "text-muted" : good ? "text-positive" : "text-negative";
  return (
    <span className={`tabular-nums ${className}`}>
      <span className={color}>
        {delta >= 0 ? "↑" : "↓"} {formatMoney(Math.abs(delta), currency)}
        {start !== 0 && ` (${formatPercent(pct).replace(/^[+−]/, "")})`}
      </span>
      {label && <span className="text-muted"> {label}</span>}
    </span>
  );
}
