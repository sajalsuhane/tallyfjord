"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isCurrency, type Currency } from "@/lib/format";
import { type Instrument, type Quote } from "@/lib/market";
import { refreshMarket, saveHoldings, unlinkHoldings } from "@/lib/prices";
import { getQuote, quoteError, searchFunds } from "@/lib/quoteFeeds";

export async function lookupPrice(instrument: Instrument, currency: Currency): Promise<{ quotes: Quote[]; error?: string }> {
  try {
    if (!isCurrency(currency) || typeof instrument.symbol !== "string" || instrument.symbol.length > 150) {
      return { quotes: [], error: "Check the currency and symbol." };
    }
    const { source, symbol } = instrument;
    const quotes = source === "mf" || source === "nps"
      ? await searchFunds(source, symbol)
      : [await getQuote({ source, symbol: symbol.trim().toUpperCase() }, currency)];
    return { quotes };
  } catch (error) {
    return { quotes: [], error: quoteError(error) };
  }
}

export async function saveMarketAccount(id: number, positions: (Instrument & { units: number })[]) {
  try {
    const updated = await saveHoldings(id, positions);
    revalidatePath("/", "layout");
    return { updated };
  } catch (error) {
    return { error: quoteError(error) };
  }
}

export async function stopMarketAccount(id: number) {
  unlinkHoldings(id);
  revalidatePath("/", "layout");
  redirect(`/accounts/${id}`);
}

export async function refreshPrices(form: FormData) {
  await refreshMarket({ fx: form.has("fx"), gold: form.has("gold"), automatic: form.has("automatic") });
  revalidatePath("/", "layout");
}

export async function refreshIfDue() {
  if (await refreshMarket()) revalidatePath("/", "layout");
}
