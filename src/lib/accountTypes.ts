// Offer common account types first. Retain older subtype keys for imported accounts.
export type AccountGroup = "asset" | "liability";

type Subtype = readonly [name: string, display: string];
type TypeDef = { display: string; group: AccountGroup; color: string; subtypes: readonly Subtype[] };

export const ACCOUNT_TYPES = {
  depository: {
    display: "Cash", group: "asset", color: "#128574",
    subtypes: [
      ["checking", "Current / checking account"], ["savings", "Savings account"], ["cd", "Fixed or term deposit"],
      ["wallet", "Wallet or cash on hand"], ["money_market", "Money market"], ["other", "Other cash"],
    ],
  },
  brokerage: {
    display: "Investments", group: "asset", color: "#546dcc",
    subtypes: [
      ["brokerage", "Investment portfolio"], ["etf", "Exchange-traded fund"], ["mutual_fund", "Mutual fund"],
      ["stock_plan", "Shares"], ["bonds", "Bonds"], ["pension", "Pension fund"], ["retirement", "Retirement savings"],
      ["metal", "Precious metals"], ["cryptocurrency", "Digital assets"], ["education", "Education savings"],
      ["st_401k", "401(k)"], ["ira", "IRA"], ["roth", "Roth IRA"], ["health_savings_account", "Health savings account"],
      ["other", "Other investment"],
    ],
  },
  real_estate: {
    display: "Property", group: "asset", color: "#b18a28",
    subtypes: [["primary_home", "Home"], ["rental", "Rental property"], ["land", "Land"], ["other", "Other property"]],
  },
  vehicle: {
    display: "Vehicles", group: "asset", color: "#2399b0",
    subtypes: [["car", "Car"], ["motorcycle", "Motorcycle"], ["boat", "Boat"], ["other", "Other vehicle"]],
  },
  valuables: {
    display: "Valuables", group: "asset", color: "#9e60c5",
    subtypes: [["jewelry", "Jewellery"], ["art", "Art"], ["collectibles", "Collection"], ["other", "Other valuable"]],
  },
  other_asset: { display: "Other assets", group: "asset", color: "#64748b", subtypes: [["other", "Other"]] },
  credit: { display: "Credit cards", group: "liability", color: "#c14b60", subtypes: [["credit_card", "Credit card"]] },
  loan: {
    display: "Loans", group: "liability", color: "#c9712a",
    subtypes: [
      ["mortgage", "Mortgage"], ["student", "Education loan"], ["auto", "Vehicle finance"],
      ["personal", "Personal loan"], ["business", "Business loan"], ["other", "Other borrowing"],
    ],
  },
  other_liability: { display: "Other debts", group: "liability", color: "#86776d", subtypes: [["other", "Other"]] },
} as const satisfies Record<string, TypeDef>;

export type AccountType = keyof typeof ACCOUNT_TYPES;

/** Display order of account groups. */
export const TYPE_ORDER = Object.keys(ACCOUNT_TYPES) as AccountType[];

export function isAccountType(value: unknown): value is AccountType {
  return typeof value === "string" && Object.hasOwn(ACCOUNT_TYPES, value);
}

export function groupOf(type: AccountType): AccountGroup {
  return ACCOUNT_TYPES[type].group;
}

export function isValidSubtype(type: AccountType, subtype: string) {
  return ACCOUNT_TYPES[type].subtypes.some(([name]) => name === subtype);
}

export function defaultSubtype(type: AccountType): string {
  return ACCOUNT_TYPES[type].subtypes[0][0];
}

export function subtypeDisplay(type: AccountType, subtype: string | null) {
  return ACCOUNT_TYPES[type].subtypes.find(([name]) => name === subtype)?.[1] ??
    (subtype ? subtype.replace(/_/g, " ") : ACCOUNT_TYPES[type].display);
}

export type TypeAndSubtype = { type: AccountType; subtype: string };

/** Best-effort guess of type/subtype from free text (CSV import, legacy categories). */
export function guessType(text: string): TypeAndSubtype | null {
  const t = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!t) return null;
  for (const type of TYPE_ORDER) {
    if (type.replace(/_/g, "") === t || ACCOUNT_TYPES[type].display.toLowerCase().replace(/[^a-z0-9]/g, "") === t) {
      return { type, subtype: defaultSubtype(type) };
    }
  }
  const rules: [RegExp, AccountType, string][] = [
    [/etf/, "brokerage", "etf"],
    [/mutualfund/, "brokerage", "mutual_fund"],
    [/credit|card|visa|amex|mastercard/, "credit", "credit_card"],
    [/mortgage|heloc/, "loan", "mortgage"],
    [/student/, "loan", "student"],
    [/autoloan|carloan/, "loan", "auto"],
    [/loan|debt|liabilit/, "loan", "other"],
    [/roth401k/, "brokerage", "st_401k"],
    [/401k/, "brokerage", "st_401k"],
    [/403b/, "brokerage", "retirement"],
    [/roth/, "brokerage", "roth"],
    [/ira/, "brokerage", "ira"],
    [/hsa|healthsaving/, "brokerage", "health_savings_account"],
    [/529/, "brokerage", "education"],
    [/crypto|bitcoin|btc|eth|coinbase/, "brokerage", "cryptocurrency"],
    [/retire|pension/, "brokerage", "retirement"],
    [/brokerage|invest|stock|fund|etf/, "brokerage", "brokerage"],
    [/rental/, "real_estate", "rental"],
    [/house|home|property|realestate|condo/, "real_estate", "primary_home"],
    [/boat/, "vehicle", "boat"],
    [/car|vehicle|truck|motorcycle/, "vehicle", "car"],
    [/gold|silver|jewel|art|collect|valuable/, "valuables", "other"],
    [/saving/, "depository", "savings"],
    [/moneymarket/, "depository", "money_market"],
    [/check|cash|depository|bank/, "depository", "checking"],
  ];
  for (const [re, type, subtype] of rules) if (re.test(t)) return { type, subtype };
  return null;
}
