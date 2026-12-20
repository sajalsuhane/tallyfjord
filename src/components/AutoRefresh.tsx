"use client";

import { useEffect } from "react";
import { refreshIfDue } from "@/app/prices/actions";

// The server checks the persisted opt-in and throttles across tabs and restarts.
export function AutoRefresh() {
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void refreshIfDue().catch(() => {});
    };
    check();
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, 5 * 60_000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, []);
  return null;
}
