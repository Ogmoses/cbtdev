"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { deleteLocalDraft, listLocalDrafts, type DraftKind } from "@/lib/examOffline";

/** True when a request failed because there was no connection (as opposed to the server saying no). */
export function isNetworkError(e: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const msg = String((e as { message?: string } | null)?.message ?? e ?? "");
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg);
}

/**
 * Drafts a teacher saved while offline live in IndexedDB until the connection returns; then each one is sent to the
 * server AS A DRAFT (never published) and removed from the device. Runs on page open and whenever the browser goes online.
 * Returns how many are still waiting, and `refresh` to call after saving one locally.
 */
export function useOfflineDrafts<T>(kind: DraftKind, userId: string | undefined, syncOne: (payload: T) => Promise<void>, onSynced: () => void) {
  const [pending, setPending] = useState(0);
  const syncRef = useRef(syncOne);
  syncRef.current = syncOne;
  const doneRef = useRef(onSynced);
  doneRef.current = onSynced;

  const refresh = useCallback(async () => {
    if (!userId) return;
    const drafts = await listLocalDrafts<T>(kind, userId);
    if (drafts.length > 0 && navigator.onLine) {
      let synced = 0;
      for (const d of drafts) {
        try {
          await syncRef.current(d.payload);
          await deleteLocalDraft(kind, d.key);
          synced++;
        } catch {
          break; // still offline (or the server refused): keep the rest on the device and try again later
        }
      }
      if (synced > 0) doneRef.current();
    }
    setPending((await listLocalDrafts<T>(kind, userId)).length);
  }, [kind, userId]);

  useEffect(() => {
    void refresh();
    window.addEventListener("online", refresh);
    return () => window.removeEventListener("online", refresh);
  }, [refresh]);

  return { pending, refresh };
}
