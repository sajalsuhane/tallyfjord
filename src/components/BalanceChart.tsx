"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { type Currency, formatDate, formatMoney, formatMoneyCompact } from "@/lib/format";

type Point = { date: string; value: number };

export function BalanceChart({ data, color = "#ea580c", height = 280, currency = "USD" }: {
  data: Point[];
  color?: string;
  height?: number;
  currency?: Currency;
}) {
  if (data.length === 0) {
    return <div className="flex items-center justify-center text-sm text-muted" style={{ height }}>No balance history yet</div>;
  }
  if (data.length === 1) {
    return (
      <div className="notice flex flex-col items-center justify-center text-center" style={{ height }}>
        <p className="font-medium text-foreground">First balance · {formatDate(data[0].date)}</p>
        <p>Changes will appear here after the next update.</p>
      </div>
    );
  }
  const gradientId = `fill-${color.replace("#", "")}`;
  // Short spans label days ("Sep 30"); longer ones label months ("Sep '26").
  const spanDays = (Date.parse(data[data.length - 1].date) - Date.parse(data[0].date)) / 86_400_000;
  const tickFormat: Intl.DateTimeFormatOptions = spanDays <= 120 ? { month: "short", day: "numeric" } : { month: "short", year: "2-digit" };
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data.map((p) => ({ ...p, timestamp: Date.parse(p.date) }))} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.3} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.08} />
        <XAxis
          dataKey="timestamp"
          type="number"
          scale="utc"
          domain={["dataMin", "dataMax"]}
          tickFormatter={(d: number) => formatDate(new Date(d).toISOString().slice(0, 10), tickFormat)}
          tick={{ fontSize: 11, fill: "currentColor", opacity: 0.6 }}
          axisLine={false}
          tickLine={false}
          minTickGap={40}
        />
        <YAxis
          tickFormatter={(v: number) => formatMoneyCompact(v, currency)}
          tick={{ fontSize: 11, fill: "currentColor", opacity: 0.6 }}
          axisLine={false}
          tickLine={false}
          width={64}
          domain={["auto", "auto"]}
        />
        <Tooltip
          formatter={(v: number) => [formatMoney(v, currency), "Balance"]}
          labelFormatter={(d: number) => formatDate(new Date(d).toISOString().slice(0, 10))}
          contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
        />
        <Area isAnimationActive={false} type="stepAfter" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${gradientId})`} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
