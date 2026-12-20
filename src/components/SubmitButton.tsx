"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({ label, busy }: { label: string; busy: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="btn">{pending ? busy : label}</button>;
}
