import "server-only";
import { type Currency, isCurrency } from "./format";
import { type Instrument, METALS, type Quote, validInstrument } from "./market";

const GRAMS_PER_TROY_OUNCE = 31.1034768;
const DAY = 86_400_000;

export class QuoteError extends Error {}

export function quoteError(error: unknown) {
  return error instanceof QuoteError ? error.message : "Price feed unavailable. Try again later.";
}

async function request(url: string) {
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    headers: { "User-Agent": "NetWorth/1.0 (personal portfolio tracker)" },
  });
  if (!response.ok) {
    if (response.status === 404) throw new QuoteError("Symbol not found.");
    throw new QuoteError(`Price feed returned HTTP ${response.status}. Try again later.`);
  }
  return response;
}

function numericPrice(raw: unknown) {
  if (typeof raw === "string" && /^\d+(\.\d+)?$/.test(raw.trim())) raw = Number(raw);
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : null;
}

function checked<T extends { price: number; date: string }>(q: T): T {
  const t = Date.parse(q.date);
  if (numericPrice(q.price) === null || !Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== q.date ||
      t > Date.now() + DAY) throw new QuoteError("Invalid price or date from provider.");
  if (t < Date.now() - 10 * DAY) throw new QuoteError(`Last quote is too old (${q.date}).`);
  return q;
}

export async function referenceRate(base: string, currency: Currency) {
  const data = await (await request(`https://api.frankfurter.dev/v2/rate/${base}/${currency}`)).json();
  if (data?.base !== base || data.quote !== currency || typeof data.rate !== "number") {
    throw new QuoteError("Unexpected reference rate.");
  }
  return checked({ price: data.rate as number, date: data.date as string });
}

async function tickerQuote(symbol: string): Promise<Quote> {
  const data = await (await request(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`)).json();
  const meta = data?.chart?.result?.[0]?.meta;
  if (meta?.symbol !== symbol || !["EQUITY", "ETF", "MUTUALFUND", "CRYPTOCURRENCY"].includes(meta.instrumentType)) {
    throw new QuoteError("No supported security found for this ticker.");
  }
  // Some exchanges quote shares in minor units (e.g. pence on the LSE).
  const minor = new Map([["GBp", "GBP"], ["GBX", "GBP"], ["ZAc", "ZAR"], ["ILA", "ILS"]]).get(meta.currency);
  const currency = minor ?? meta.currency;
  if (!isCurrency(currency)) throw new QuoteError("Unsupported quote currency or unit.");
  if (typeof meta.regularMarketPrice !== "number" || typeof meta.regularMarketTime !== "number" ||
      meta.regularMarketTime * 1000 > Date.now() + 300000 || typeof meta.exchangeTimezoneName !== "string") {
    throw new QuoteError("Missing market price or time.");
  }
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: meta.exchangeTimezoneName }).format(meta.regularMarketTime * 1000);
  return checked<Quote>({
    source: "ticker", symbol, name: String(meta.longName || meta.shortName || symbol),
    price: meta.regularMarketPrice / (minor ? 100 : 1), currency, date,
  });
}

function indianDate(raw: string) {
  const parts = /^(\d{1,2})-(\d{2}|[A-Za-z]{3})-(\d{4})$/.exec(raw);
  if (!parts) return "";
  const month = parts[2].length === 2 ? parts[2] : String(
    "jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(parts[2].toLowerCase()) + 1,
  ).padStart(2, "0");
  return `${parts[3]}-${month}-${parts[1].padStart(2, "0")}`;
}

// AMFI publishes both a combined scheme name and a format with separate plan/option columns.
export function parseAmfi(text: string) {
  const quotes: Quote[] = [];
  for (const line of text.split(/\r?\n/)) {
    const fields = line.split(";").map((s) => s.trim());
    if (![6, 8].includes(fields.length) || !/^\d{6}$/.test(fields[0])) continue;
    const price = numericPrice(fields.at(-2));
    if (price && fields[3]) quotes.push({
      source: "mf", symbol: fields[0], name: fields.slice(3, -2).filter(Boolean).join(" · "),
      price, currency: "INR", date: indianDate(fields.at(-1)!),
    });
  }
  return quotes;
}

export function parseNps(data: unknown) {
  const quotes: Quote[] = [];
  if (!Array.isArray(data)) return quotes;
  for (const row of data) {
    const price = numericPrice(row?.NAV);
    const symbol = row?.["Scheme Code"];
    const name = row?.["Scheme Name"];
    if (price && typeof name === "string" && name && validInstrument({ source: "nps", symbol })) {
      quotes.push({ source: "nps", symbol, name, price, currency: "INR", date: indianDate(row["Last Updated"]) });
    }
  }
  return quotes;
}

// Download the public lists once for a batch of searches and valuations.
// No account names, folio numbers, or search text go to either provider.
const lists = new Map<string, { expires: number; pending: Promise<Quote[]> }>();
async function fundList(source: "mf" | "nps") {
  const cached = lists.get(source);
  if (cached && cached.expires > Date.now()) return cached.pending;
  const pending = (async () => {
    const quotes = source === "mf"
      ? parseAmfi(await (await request("https://portal.amfiindia.com/spages/NAVAll.txt")).text())
      : parseNps((await (await request("https://npsnav.in/api/latest")).json())?.data);
    if (!quotes.length) throw new QuoteError("No NAVs available from this provider.");
    return quotes;
  })();
  lists.set(source, { expires: Date.now() + 5 * 60000, pending });
  try {
    return await pending;
  } catch (error) {
    lists.delete(source);
    throw error;
  }
}

export async function searchFunds(source: "mf" | "nps", text: string) {
  const terms = text.toLowerCase().match(/[a-z0-9]+/g);
  if (!terms?.length || text.trim().length < 2) throw new QuoteError("Enter a scheme name or public code.");
  const results = (await fundList(source)).filter((q) => {
    const words = (q.symbol + " " + q.name).toLowerCase().match(/[a-z0-9]+/g)!;
    return terms.every((term) => words.some((w) => term.length <= 2 ? w === term : w.includes(term)));
  });
  if (!results.length) throw new QuoteError("No matching schemes. Try fewer words or a public scheme code.");
  const valid = results.filter((q) => {
    try { checked(q); return true; } catch { return false; }
  });
  if (!valid.length) throw new QuoteError("No recent NAV available for this scheme.");
  return valid.slice(0, 30);
}

export async function getQuote(instrument: Instrument, currency: Currency): Promise<Quote> {
  if (!validInstrument(instrument)) throw new QuoteError("Check the ticker or scheme code.");
  const { source, symbol } = instrument;
  if (source === "ticker") return tickerQuote(symbol);
  if (source === "cash") {
    if (symbol !== currency) throw new QuoteError("Use the account currency for cash.");
    return { source, symbol, currency, name: "Cash", price: 1, date: new Date().toISOString().slice(0, 10) };
  }
  if (source === "metal") {
    const { price, date } = await referenceRate(symbol, currency);
    return { source, symbol, currency, name: METALS[symbol as keyof typeof METALS], price: price / GRAMS_PER_TROY_OUNCE, date };
  }
  const quote = (await fundList(source)).find((q) => q.symbol === symbol);
  if (!quote) throw new QuoteError("Scheme code not found in the latest NAV list.");
  return checked(quote);
}
