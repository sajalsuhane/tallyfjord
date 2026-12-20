/** Local initials support names in any script without loading third-party logos. */
export function InstitutionAvatar({ name, color }: { name: string; color: string }) {
  const first = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(name.trim()).containing(0);
  return (
    <span
      className="flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold"
      style={{
        background: `color-mix(in srgb, ${color} 14%, var(--surface))`,
        color: `color-mix(in srgb, ${color} 25%, var(--foreground))`,
      }}
      aria-hidden
    >
      {first?.segment.toUpperCase() || "?"}
    </span>
  );
}
