"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Dashboard", icon: "dashboard" },
  { href: "/accounts", label: "Accounts", icon: "accounts" },
  { href: "/prices", label: "Market prices", icon: "prices" },
  { href: "/accounts/update", label: "Update balances", icon: "update" },
  { href: "/import", label: "Import CSV", icon: "import" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const current = /^\/accounts\/(\d+|new)$/.test(pathname) ? "/accounts" : pathname;

  return (
    <aside
      className="flex flex-col border-b border-border bg-surface lg:fixed lg:inset-y-0 lg:left-0 lg:w-56 lg:overflow-y-auto lg:border-r lg:border-b-0"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="flex items-center justify-between px-4 py-3 sm:px-7 lg:py-8">
        <Link href="/" className="inline-flex items-center gap-2.5 text-xl font-semibold tracking-tight" onClick={() => setOpen(false)}>
          <svg aria-hidden className="size-9" viewBox="0 0 40 40">
            <rect width="40" height="40" rx="11" fill="#083e36"/>
            <circle cx="24.5" cy="11" r="4.4" fill="#f7d69b"/>
            <path d="M4 22 14 8l9 14H4Z" fill="#acf2ce"/>
            <path d="M18 22 30 12l6 10H18Z" fill="#57b797"/>
            <path d="M6 25h28l-4 3H10zm7 6h14l-3 2h-8z" fill="#e4fff1"/>
          </svg>
          Tallyfjord
        </Link>
        <button
          ref={toggle}
          type="button"
          aria-expanded={open}
          aria-controls="sidebar-links"
          className="btn-ghost lg:hidden"
          onClick={() => setOpen(!open)}
        >
          <Icon name={open ? "close" : "menu"} className="size-4" />
          {open ? "Close" : "Menu"}
        </button>
      </div>
      <div id="sidebar-links" className={`${open ? "flex" : "hidden"} grow flex-col justify-between gap-5 px-3 pb-5 sm:px-6 lg:flex lg:px-4`}>
        <nav aria-label="Main" className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
          {NAV.map(({ href, label, icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={current === href ? "page" : undefined}
              onClick={() => setOpen(false)}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                current === href ? "bg-accent/10 font-semibold text-accent" : "font-medium text-muted hover:bg-background hover:text-foreground"
              }`}
            >
              <Icon name={icon} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 pt-5 text-xs text-muted lg:flex-col lg:items-start">
          <span className="inline-flex items-center gap-2"><Icon name="local" className="size-4 text-accent" /> Stored locally</span>
          <a href="/api/export" className="text-link inline-flex items-center gap-2">
            <Icon name="export" className="size-4" /> Export balances
          </a>
        </div>
      </div>
    </aside>
  );
}
