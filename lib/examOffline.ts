"use client";

import type { AnswersMap, ExamData } from "@/components/exam/ExamInterface";
import type { ClockAnchor } from "@/lib/serverClock";

/**
 * Offline continuity for a running exam. Everything is stored on THIS device in IndexedDB, keyed by
 * user + exam + session, and holds only what the student already sees: the question text and options (never answer keys),
 * their own answers and flags, and the last server deadline. It is wiped on sign-out, after a confirmed submit, and
 * automatically when older than 24 hours.
 */
export interface OfflineExamRecord {
  key: string;
  userId: string;
  examId: string;
  sessionId: string;
  batchId: string;
  studentName: string;
  exam: ExamData;
  answers: AnswersMap;
  deadlineAt: string;
  clock: ClockAnchor;
  pendingSubmit: boolean;
  savedAt: number;
}

export const OFFLINE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Must match SW_VERSION in public/sw.js. */
export const STATIC_CACHE = "static-v2";
const DB = "cbt-exam-offline";
const STORE = "sessions";

export const recordKey = (userId: string, examId: string, sessionId: string) => `${userId}:${examId}:${sessionId}`;

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "key" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null); // private mode / storage blocked: the exam still works online, just without the offline copy
    }
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveRecord(rec: OfflineExamRecord) {
  await run("readwrite", (s) => s.put(rec));
}

export async function deleteRecord(key: string) {
  await run("readwrite", (s) => s.delete(key));
}

/** The newest still-fresh record for this person and exam (used to carry on after a reload with no connection). */
export async function findActiveRecord(userId: string, examId: string): Promise<OfflineExamRecord | null> {
  const all = (await run("readonly", (s) => s.getAll())) as OfflineExamRecord[] | null;
  const fresh = (all ?? []).filter((r) => r.userId === userId && r.examId === examId && Date.now() - r.savedAt < OFFLINE_MAX_AGE_MS);
  return fresh.sort((a, b) => b.savedAt - a.savedAt)[0] ?? null;
}

/** Removes anything older than 24 hours. Called whenever an exam page opens. */
export async function purgeStale() {
  const all = (await run("readonly", (s) => s.getAll())) as OfflineExamRecord[] | null;
  for (const r of all ?? []) if (Date.now() - r.savedAt >= OFFLINE_MAX_AGE_MS) await deleteRecord(r.key);
}

/** Sign-out on a shared computer: nothing about anyone's exam stays behind. */
export async function clearAllExamData() {
  await run("readwrite", (s) => s.clear());
  try {
    Object.keys(localStorage).filter((k) => k.startsWith("cbt-answers-")).forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "purge-exam-shell" });
  } catch {
    // ignore
  }
}

/**
 * Gets this exam page and the files it needs into the browser cache while the connection is good, so reloading
 * with no connection still opens it. Only the page shell and static files, never exam data.
 */
export async function primeOfflineShell() {
  try {
    if (!("serviceWorker" in navigator) || !("caches" in window)) return;
    await navigator.serviceWorker.ready;
    await fetch(location.href, { headers: { "x-exam-shell": "1" }, credentials: "same-origin" });
    const cache = await caches.open(STATIC_CACHE);
    const urls = [...document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src], link[rel='stylesheet'][href]")]
      .map((el) => ("src" in el && el.src ? el.src : (el as HTMLLinkElement).href))
      .filter((u) => u.startsWith(location.origin + "/_next/static/"));
    await Promise.all(
      urls.map(async (u) => {
        if (!(await cache.match(u))) await cache.add(u).catch(() => undefined);
      }),
    );
  } catch {
    // priming is a bonus: never let it affect the exam
  }
}
