"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

type Option = { value: string; label: string };

/** Select boxes that write to the URL query string, so the chart state is linkable and server-rendered. */
export function ChartControls({ controls }: { controls: { param: string; value: string; options: Option[]; ariaLabel: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  return (
    <div className="flex flex-wrap gap-2">
      {controls.map((c) => (
        <select
          key={c.param}
          aria-label={c.ariaLabel}
          value={c.value}
          onChange={(e) => {
            const next = new URLSearchParams(params);
            next.set(c.param, e.target.value);
            router.replace(`${pathname}?${next}`, { scroll: false });
          }}
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-medium outline-none hover:bg-background focus:border-accent"
        >
          {c.options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      ))}
    </div>
  );
}
