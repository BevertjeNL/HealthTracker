"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { syncRunsAction } from "@/app/runs/actions";

// A Strava import walks the whole history, so opening the app does it at most this often.
const SYNC_EVERY_MS = 15 * 60_000;
const SYNC_KEY = "pulse.last-auto-sync";

// New runs are fetched when the app is opened or focused; Health ingest happens outside this browser session.
// Re-reading the dynamic server pages afterwards makes every recommendation use the newest data.
export function LiveCoachRefresh() {
  const router = useRouter();
  useEffect(() => {
    let lastRefresh = Date.now();
    const importRuns = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        if (Date.now() - Number(window.localStorage.getItem(SYNC_KEY)) < SYNC_EVERY_MS) return;
        window.localStorage.setItem(SYNC_KEY, String(Date.now()));
        const result = await syncRunsAction();
        if (!result.error) router.refresh();
      } catch {
        // The page keeps showing the data it already has.
      }
    };
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void importRuns();
      if (Date.now() - lastRefresh < 30_000) return;
      lastRefresh = Date.now();
      router.refresh();
    };
    void importRuns();
    const interval = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return null;
}
