import { type Currency, isCurrency, roundMoney } from "./format";

export const SOURCES = {
  ticker: "Stock, ETF, US fund or crypto",
  mf: "Indian mutual fund",
  nps: "NPS pension fund",
  metal: "Precious metal (grams)",
  cash: "Cash in account currency",
};
export const METALS = { XAU: "Gold (24K)", XAG: "Silver", XPT: "Platinum", XPD: "Palladium" };
export type Source = keyof typeof SOURCES;
export type Instrument = { source: Source; symbol: string };
export type Quote = Instrument & { name: string; price: number; currency: Currency; date: string };
export type Position = Quote & { units: number };
export type PriceOptions = { gold: boolean; fx: boolean; automatic: boolean };

export function validInstrument({ source, symbol }: Instrument) {
  if (typeof symbol !== "string") return false;
  switch (source) {
    case "ticker": return /^(?=.*[A-Z])[A-Z0-9][A-Z0-9.-]{0,19}$/.test(symbol);
    case "mf": return /^\d{6}$/.test(symbol);
    case "nps": return /^SM\d{6}$/.test(symbol);
    case "metal": return Object.hasOwn(METALS, symbol);
    case "cash": return isCurrency(symbol);
    default: return false;
  }
}

export function positionTotal(positions: Position[], currency: Currency, rates: Record<string, number>) {
  const total = positions.reduce((sum, p) => {
    const conversion = p.currency === currency ? 1 : rates[currency] / rates[p.currency];
    return sum + p.units * p.price * conversion;
  }, 0);
  return roundMoney(total, currency);
}

export function unitPrice(quote: Quote) {
  return new Intl.NumberFormat(quote.currency === "INR" ? "en-IN" : "en-US", {
    style: "currency", currency: quote.currency, maximumFractionDigits: 6,
  }).format(quote.price) + (quote.source === "metal" ? "/g" : "");
}
