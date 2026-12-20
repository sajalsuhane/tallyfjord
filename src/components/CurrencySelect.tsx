import { getReportingCurrency } from "@/lib/db";
import { CURRENCY_CODES, currencyLabel } from "@/lib/format";

export function CurrencySelect({ defaultValue = getReportingCurrency(), id = "currency", label = "Currency", disabled = false }: {
  defaultValue?: string; id?: string; label?: string; disabled?: boolean;
}) {
  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} name="currency" className="input" defaultValue={defaultValue} disabled={disabled}>
        {CURRENCY_CODES.map((code) => <option key={code} value={code}>{currencyLabel(code)}</option>)}
      </select>
    </div>
  );
}
