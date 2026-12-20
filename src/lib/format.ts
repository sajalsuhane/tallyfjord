/** Use the same full-ICU currency list for form choices and server validation. */
export type Currency = string;
export const CURRENCY_CODES = Intl.supportedValuesOf("currency");
const names = new Intl.DisplayNames("en", { type: "currency" });
const codes = new Set(CURRENCY_CODES);

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && codes.has(value);
}

export function currencyLabel(currency: Currency) {
  return `${currency} · ${names.of(currency)}`;
}

// Fixed locales keep server and browser output consistent. Use the currency's
// regional grouping where practical, and avoid ambiguous bare dollar signs.
const locales: Record<string, string> = {
  BRL: "pt-BR", CHF: "de-CH", CZK: "cs-CZ", DKK: "da-DK", EUR: "de-DE", GBP: "en-GB",
  HUF: "hu-HU", IDR: "id-ID", INR: "en-IN", JPY: "ja-JP", KRW: "ko-KR", NOK: "nb-NO",
  PLN: "pl-PL", RON: "ro-RO", RUB: "ru-RU", SEK: "sv-SE", TRY: "tr-TR", VND: "vi-VN",
};
const formatters = new Map<string, Intl.NumberFormat>();
function formatter(currency: Currency, style: "whole" | "cents" | "compact") {
  const key = `${currency}:${style}`;
  let f = formatters.get(key);
  if (!f) {
    const opts: Intl.NumberFormatOptions = { style: "currency", currency };
    // The default precision matches the currency's minor units (JPY 0, KWD 3, etc.).
    if (style === "whole") opts.maximumFractionDigits = 0;
    if (style === "compact") Object.assign(opts, { notation: "compact", maximumFractionDigits: 1 });
    f = new Intl.NumberFormat(locales[currency] ?? "en-US", opts);
    formatters.set(key, f);
  }
  return f;
}

export const formatMoney = (n: number, currency: Currency = "USD") => formatter(currency, "whole").format(n);
export const formatMoneyCents = (n: number, currency: Currency = "USD") => formatter(currency, "cents").format(n);
export const formatMoneyCompact = (n: number, currency: Currency = "USD") => formatter(currency, "compact").format(n);

export function roundMoney(n: number, currency: Currency) {
  const digits = formatter(currency, "cents").resolvedOptions().maximumFractionDigits ?? 2;
  const scale = 10 ** digits;
  return Math.round(n * scale) / scale;
}

export function formatPercent(n: number) {
  return (n >= 0 ? "+" : "−") + Math.abs(n * 100).toFixed(1) + "%";
}

/** Always display calendar dates in UTC so a western time zone cannot move them back a day. */
export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
}

/** "today", "3 days ago", "2 months ago" relative to today. */
export function formatRelativeDate(iso: string, today = todayISO()) {
  const days = Math.round((Date.parse(today) - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} month${months === 1 ? "" : "s"} ago`;
  const years = Math.round(days / 365);
  return `${years} year${years === 1 ? "" : "s"} ago`;
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Accept decimal commas and dots. Keep grouped "1,234" compatible with existing CSVs. */
export function parseAmount(raw: string): number | null {
  let s = raw.trim().normalize("NFKC")
    .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15))
    .replace(/٫/g, ".").replace(/٬/g, ",")
    .replace(/[\p{Sc}\s'’\u200e\u200f\u061c]/gu, "");
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-") || s.startsWith("−")) {
    if (negative) return null;
    negative = true;
    s = s.slice(1);
  }
  if (/^0,\d+$/.test(s)) {
    s = s.replace(",", ".");
  } else if (s.includes(",")) {
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) || /^\d{1,2}(,\d{2})+,\d{3}(\.\d+)?$/.test(s)) {
      s = s.replace(/,/g, "");
    } else if (/^(\d*|\d{1,3}(\.\d{3})+),\d+$/.test(s)) {
      s = s.replace(/\./g, "").replace(",", ".");
    }
  } else if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

/** Prefer ISO dates. Preserve month-first for ambiguous slash dates in existing CSVs. */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let match = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ].*)?$/);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/))) {
    [m, d, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (m > 12) [m, d] = [d, m];
    if (y < 100) y += 2000;
  } else if ((match = s.match(/^(\d{1,2})[.-](\d{1,2})[.-](\d{4})$/))) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else {
    return null;
  }
  if (y < 1000 || m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
