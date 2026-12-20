"use client";

import { useState } from "react";
import { ACCOUNT_TYPES, type AccountType, defaultSubtype, isValidSubtype, subtypeDisplay, TYPE_ORDER } from "@/lib/accountTypes";

/** Update the subtype list when the account type changes. */
export function TypeSubtypeSelect({ defaultType = "depository", defaultSub, onTypeChange, assetsOnly }: {
  defaultType?: AccountType;
  defaultSub?: string;
  onTypeChange?: (type: AccountType) => void;
  assetsOnly?: boolean;
}) {
  const [type, setType] = useState<AccountType>(defaultType);
  const [subtype, setSubtype] = useState(defaultSub ?? defaultSubtype(defaultType));

  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label className="label" htmlFor="type">Type</label>
        <select
          id="type"
          name="type"
          className="input"
          value={type}
          onChange={(e) => {
            const next = e.target.value as AccountType;
            setType(next);
            onTypeChange?.(next);
            setSubtype(defaultSubtype(next));
          }}
        >
          {(["asset", "liability"] as const).filter((group) => !assetsOnly || group === "asset").map((group) => (
            <optgroup key={group} label={group === "asset" ? "Assets" : "Liabilities"}>
              {TYPE_ORDER.filter((t) => ACCOUNT_TYPES[t].group === group).map((t) => (
                <option key={t} value={t}>{ACCOUNT_TYPES[t].display}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="subtype">Subtype</label>
        <select id="subtype" name="subtype" className="input" value={subtype} onChange={(e) => setSubtype(e.target.value)}>
          {!isValidSubtype(type, subtype) && <option value={subtype}>{subtypeDisplay(type, subtype)}</option>}
          {ACCOUNT_TYPES[type].subtypes.map(([name, display]) => (
            <option key={name} value={name}>{display}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
