"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getSupabaseBrowserClient } from "@/lib/database/supabase-browser";

export type RealtimeSyncState = "connecting" | "live" | "polling";

/**
 * Subscribes to Supabase Realtime changes for A-Series workflow tables.
 * Automatically falls back to periodic React Query polling when Realtime
 * is disconnected or tables are not yet in `supabase_realtime` publication.
 */
export function useWorkflowRealtime(queryKeys: Array<readonly unknown[]>, pollMs = 30_000): RealtimeSyncState {
  const queryClient = useQueryClient();
  const [syncState, setSyncState] = useState<RealtimeSyncState>("connecting");

  const keySignature = JSON.stringify(queryKeys);

  useEffect(() => {
    let active = true;
    const keys: Array<readonly unknown[]> = JSON.parse(keySignature);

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
            setSyncState("live");
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            setSyncState("polling");
          }
        });
    } catch {
      setSyncState("polling");
    }

    // Reliable fallback poll whenever realtime isn't live
    const timer = window.setInterval(() => {
      if (active) invalidateAll();
    }, pollMs);

    return () => {
      active = false;
      window.clearInterval(timer);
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
