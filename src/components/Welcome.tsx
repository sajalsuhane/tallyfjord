import Link from "next/link";
import { getReportingCurrency } from "@/lib/db";
import { Icon } from "./Icon";

export function Welcome() {
  const currency = getReportingCurrency();
  const choices = [
    { icon: "accounts", href: "/accounts/new", title: "Enter a balance", copy: "Start with a savings account, property or a loan. Add another balance whenever it changes." },
    { icon: "prices", href: "/accounts/new?mode=market", title: "Track investments", copy: "Enter your shares, fund units or metal weights, then let online quotes update the value." },
    { icon: "import", href: "/import", title: "Import a CSV", copy: "Bring in past balances from a spreadsheet. Review the accounts and dates before saving." },
  ] as const;

  return (
    <div className="space-y-7">
      <header className="relative isolate overflow-hidden rounded-3xl bg-[#083e36] px-6 py-8 text-white sm:p-10 xl:p-14">
        <svg aria-hidden viewBox="0 0 540 340" className="pointer-events-none absolute right-0 bottom-0 -z-10 h-full w-full opacity-15 sm:w-[55%] sm:opacity-100" preserveAspectRatio="xMaxYMax meet">
          <circle cx="374" cy="158" r="91" fill="#f7d69b" />
          <circle cx="374" cy="158" r="118" fill="none" stroke="#f7d69b" strokeOpacity=".25" />
          <path d="M65 246 201 97l50 46 48-29 136 132Z" fill="#307f69" />
          <path d="m178 122 23-25 27 25-21-8-9 10-5-9Z" fill="#b3ead5" />
          <path d="m169 253 124-83 52 34 128-89 67 43v95Z" fill="#5fb194" />
          <path d="M75 231h465v109H0Z" fill="#236c60" />
          <path d="M92 235h448M168 250h295m-250 21h180m-108 27h148m-71 20h115" fill="none" stroke="#a4e4bf" strokeWidth="2" opacity=".45" />
          <path d="m0 188 66-27 79 18 87 59 53 13-108 22 104 39 54 28H0Z" fill="#104d42" />
          <path d="M540 91 470 189l-54 25-38 23 127 24-65 24 100 19Z" fill="#114e43" />
          <path d="M0 338q85-62 168-31l83 33H0ZM540 223l-44 37 36 9-118 41-31 30h157Z" fill="#0b3f37" />
          <path d="M306 240h59m-47 15h67m-56 24h30m-5 27h17" fill="none" stroke="#f7d69b" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <div className="sm:w-[54%]">
          <p className="eyebrow text-[#a4efcc]">Welcome to Tallyfjord</p>
          <h1 className="mt-3 text-3xl leading-tight font-semibold tracking-tight sm:text-4xl xl:text-5xl">
            What’s your net worth?
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#e0f0eb] sm:text-base">
            Add what you own and what you owe. Your dashboard shows the difference and how it changes over time.
          </p>
          <Link href="/settings" className="mt-6 inline-flex items-center gap-2 rounded-lg border border-white/35 bg-white/10 px-3 py-2.5 text-sm font-medium hover:bg-white/20 focus-visible:outline-white">
            <Icon name="currency" className="size-4" /> Display currency · {currency}
            <Icon name="next" className="size-4" />
          </Link>
        </div>
      </header>

      <section aria-labelledby="start">
        <h2 id="start" className="mb-4 text-xl font-semibold">Choose a starting point</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {choices.map(({ icon, href, title, copy }) => (
            <Link key={href} href={href} className="card group p-5 transition-colors hover:border-accent/50 xl:p-6">
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-xl bg-accent/10 text-accent"><Icon name={icon} /></span>
                <Icon name="next" className="size-5 text-muted transition-transform group-hover:translate-x-1 group-hover:text-accent" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{copy}</p>
            </Link>
          ))}
        </div>
      </section>
      <p className="flex items-start gap-2 text-sm text-muted">
        <Icon name="local" className="size-5 shrink-0 text-accent" />
        Your balances stay in a local database. You can track them offline without connecting a bank.
      </p>
    </div>
  );
}
