import { SESSION_GRACE_MS, OFFLINE_RECONCILE_MAX_MS } from "@/lib/batchWindow";

type Entry = { value: string; flagged: boolean; at?: number };

/**
 * Which of the answers a student's device is sending may be saved RIGHT NOW?
 *  - On time (up to the deadline plus a 60 s allowance): all of them.
 *  - Later: only answers the device logged as written on or before the deadline (`at` = the device's estimate of server
 *    time when the answer last changed), and only if the device reconnects within 24 hours. Anything written after the
 *    deadline, or without a log entry, is dropped. Nothing here ever extends the time a student has to write.
 */
export function answersAllowedNow<T extends Record<string, Entry>>(answers: T, deadlineIso: string | null, nowMs = Date.now()): { answers: T; late: boolean } {
  if (!deadlineIso) return { answers, late: false };
  const deadline = new Date(deadlineIso).getTime();
  if (nowMs <= deadline + SESSION_GRACE_MS) return { answers, late: false };
  if (nowMs > deadline + OFFLINE_RECONCILE_MAX_MS) return { answers: {} as T, late: true };
  const kept = Object.fromEntries(Object.entries(answers).filter(([, a]) => typeof a.at === "number" && a.at <= deadline)) as T;
  return { answers: kept, late: true };
}
