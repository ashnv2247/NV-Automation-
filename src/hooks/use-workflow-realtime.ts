"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getSupabaseBrowserClient } from "@/lib/database/supabase-browser";

export type RealtimeSyncState = "connecting" | "live" | "polling";

/**
 * Subscribes to Supabase Realtime changes for A-Series workflow tables.
 * - Avoids redundant polling while Realtime is actively SUBSCRIBED.
 * - Pauses fallback polling when the browser tab is hidden.
 * - Triggers an authoritative refresh when the tab becomes visible again.
 */
export function useWorkflowRealtime(queryKeys: Array<readonly unknown[]>, pollMs = 30_000): RealtimeSyncState {
  const queryClient = useQueryClient();
  const [syncState, setSyncState] = useState<RealtimeSyncState>("connecting");
  const syncStateRef = useRef<RealtimeSyncState>("connecting");

  const keySignature = JSON.stringify(queryKeys);

  useEffect(() => {
    let active = true;
    const keys: Array<readonly unknown[]> = JSON.parse(keySignature);

    function setStateSafe(next: RealtimeSyncState) {
      syncStateRef.current = next;
      if (active) setSyncState(next);
    }

    function invalidateAll() {
      for (const qk of keys) {
        void queryClient.invalidateQueries({ queryKey: [...qk] });
      }
    }

    let channel: ReturnType<ReturnType<typeof getSupabaseBrowserClient>["channel"]> | null = null;
    try {
      const sb = getSupabaseBrowserClient();
      channel = sb
        .channel(`hive-workflow-${Math.random().toString(36).slice(2, 8)}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "events" }, invalidateAll)
        .on("postgres_changes", { event: "*", schema: "public", table: "businesses" }, invalidateAll)
        .on("postgres_changes", { event: "*", schema: "public", table: "offers" }, invalidateAll)
        .on("postgres_changes", { event: "*", schema: "public", table: "review_batches" }, invalidateAll)
        .on("postgres_changes", { event: "*", schema: "public", table: "review_decisions" }, invalidateAll)
        .subscribe((status) => {
          if (!active) return;
          if (status === "SUBSCRIBED") {
            setStateSafe("live");
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            setStateSafe("polling");
          }
        });
    } catch {
      setStateSafe("polling");
    }

    // Only poll when Realtime is NOT live AND the tab is visible
    const timer = window.setInterval(() => {
      if (!active || document.hidden || syncStateRef.current === "live") return;
      invalidateAll();
    }, pollMs);

    const onVisibilityChange = () => {
      if (active && !document.hidden) {
        invalidateAll();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (channel) {
        try {
          void getSupabaseBrowserClient().removeChannel(channel);
        } catch {
          // Ignore teardown errors
        }
      }
    };
  }, [keySignature, pollMs, queryClient]);

  return syncState;
}
