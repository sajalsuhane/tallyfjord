const paths = {
  dashboard: "M3 3h7v7H3zM14 3h7v11h-7zM3 14h7v7H3zM14 18h7v3h-7z",
  accounts: "M3 9h18L12 3 3 9Zm3 3v5m6-5v5m6-5v5M3 20h18",
  prices: "M3 4v16h18M6 15l5-6 4 3 6-8m-5 0h5v5",
  update: "M4 4v6h6M20 20v-6h-6M5 9a7.6 7.6 0 0114 0M5 15a7.6 7.6 0 0014 0",
  import: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  export: "M12 15V3M7 8l5-5 5 5M4 15v5h16v-5",
  settings: "M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 104 0 2 2 0 10-4 0zm6 10a2 2 0 104 0 2 2 0 10-4 0z",
  currency: "M2 12a10 10 0 1020 0 10 10 0 10-20 0zm0 0h20M12 2a16 16 0 000 20 16 16 0 000-20z",
  local: "M3 4h18v13H3zM8 21h8m-4-4v4M9 10l2 2 4-4",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M5 5l14 14M5 19 19 5",
  next: "M5 12h14M13 6l6 6-6 6",
  back: "M19 12H5m6-6-6 6 6 6",
  add: "M12 4v16M4 12h16",
  down: "m6 9 6 6 6-6",
};

export type IconName = keyof typeof paths;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}
      fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
