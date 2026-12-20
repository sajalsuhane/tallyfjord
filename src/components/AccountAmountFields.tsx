"use client";

import { useState, useTransition } from "react";
import { createAccount } from "@/app/actions";
import { groupOf, type AccountType } from "@/lib/accountTypes";
import { formatMoneyCents, parseAmount, todayISO, type Currency } from "@/lib/format";
import { TypeSubtypeSelect } from "./TypeSubtypeSelect";

type Mode = "balance" | "market" | "gold";
const MODES = { balance: "Balance", market: "Market prices", gold: "Gold weight" } as const;

export function NewAccountForm({ currencyField, market = false, reportingCurrency }: {
  currencyField: React.ReactNode;
  market?: boolean;
  reportingCurrency: Currency;
}) {
  const [type, setType] = useState<AccountType>(market ? "brokerage" : "depository");
  const [choice, setChoice] = useState<Mode>(market ? "market" : "balance");
  const [currency, setCurrency] = useState(reportingCurrency);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const liability = groupOf(type) === "liability";
  const mode = liability ? "balance" : choice;

  return (
    <form
      method="post"
      className="card space-y-5 p-5 sm:p-7"
      onChange={(event) => {
        setError("");
        const field = event.target;
        if (field instanceof HTMLSelectElement && field.name === "currency") setCurrency(field.value);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          const result = await createAccount(form);
          if (result?.error) setError(result.error);
        });
      }}
    >
      <div>
        <label className="label" htmlFor="name">Account name</label>
        <input id="name" name="name" className="input" placeholder={market ? "Index funds" : "Everyday savings"} required autoFocus />
      </div>
      <TypeSubtypeSelect defaultType={type} onTypeChange={setType} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="institution">Institution <span className="text-muted">(optional)</span></label>
          <input id="institution" name="institution" className="input" placeholder="Bank or provider" />
        </div>
        {currencyField}
      </div>
      {!liability && (
        <fieldset className="border-t border-border pt-5">
          <legend className="label float-left w-full">How would you like to track it?</legend>
          <div className="grid w-full grid-cols-3 gap-1 rounded-xl bg-background p-1">
            {(Object.keys(MODES) as Mode[]).map((key) => (
              <label key={key} className={`flex min-h-10 cursor-pointer items-center justify-center rounded-lg px-1 py-1.5 text-center text-sm font-medium has-focus-visible:outline-2 has-focus-visible:outline-accent ${
                mode === key ? "bg-surface text-accent shadow-sm" : "text-muted hover:text-foreground"
              }`}>
                <input type="radio" name="mode" value={key} className="sr-only" checked={mode === key} onChange={() => setChoice(key)} />
                {MODES[key]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {mode === "market" ? (
        <div className="notice">
          <input type="hidden" name="trackMarket" value="on" />
          Next, add your holdings and quantities. You can review each quote before saving the first valuation.
        </div>
      ) : (
        <AccountAmountFields key={mode} gold={mode === "gold"} liability={liability} currency={currency} />
      )}
      {error && <p className="text-sm text-negative" role="alert">{error}</p>}
      <button disabled={pending} className="btn min-h-11 w-full">
        {pending ? "Saving…" : mode === "market" ? "Add account and choose holdings" : "Add account"}
      </button>
    </form>
  );
}

function AccountAmountFields({ gold, liability, currency }: { gold: boolean; liability: boolean; currency: Currency }) {
  const [raw, setRaw] = useState("");
  const amount = parseAmount(raw);

  return (
    <div className="space-y-2">
      {gold && <input type="hidden" name="trackGold" value="on" />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="balance">{gold ? "Grams held" : liability ? "Amount owed" : "Current balance"}</label>
          <input id="balance" name="balance" className="input" inputMode="decimal" placeholder="0" aria-describedby="balance-hint"
            value={raw} onChange={(event) => setRaw(event.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="date">As of</label>
          <input id="date" name="date" type="date" className="input" defaultValue={todayISO()} />
        </div>
      </div>
      <p id="balance-hint" className="text-xs leading-relaxed text-muted">
        {gold
          ? "Applies the shared gold price per gram. You can refresh the 24K price or set your own in Settings."
          : liability ? "Enter what you owe as a positive amount. It will be subtracted from your net worth."
          : "Leave the balance empty if you want to add it later."}
      </p>
      {raw.trim() && (
        <p className="text-sm font-medium tabular-nums" aria-live="polite">
          {amount === null ? "Check the amount." : gold ? `${Math.abs(amount)} g` : `${liability ? "−" : ""}${formatMoneyCents(Math.abs(amount), currency)}`}
        </p>
      )}
    </div>
  );
}
