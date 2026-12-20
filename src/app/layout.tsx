import type { Metadata } from "next";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Sidebar } from "@/components/Sidebar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tallyfjord · Personal net worth",
  description: "Track balances, holdings and net worth on your own computer.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <a href="#main" className="sr-only z-50 rounded-lg bg-surface p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          Skip to content
        </a>
        <Sidebar />
        <main id="main" className="px-4 py-6 sm:px-7 sm:py-8 lg:ml-56 xl:px-10 xl:py-10">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
        <AutoRefresh />
      </body>
    </html>
  );
}
