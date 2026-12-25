"use client";

import type { AnswersMap, ExamData } from "@/components/exam/ExamInterface";
import type { ShuffleSettings } from "@/lib/examPayload";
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
const PRELOADS = "preloads";
const DRAFT_STORES = { question: "qdrafts", exam: "xdrafts" } as const;
export type DraftKind = keyof typeof DRAFT_STORES;
/** A pre-loaded paper is only trusted for this long. */
export const PRELOAD_TTL_MS = 20 * 60 * 1000;

export const recordKey = (userId: string, examId: string, sessionId: string) => `${userId}:${examId}:${sessionId}`;

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 3);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "key" });
        if (!db.objectStoreNames.contains(PRELOADS)) db.createObjectStore(PRELOADS, { keyPath: "key" });
        for (const name of Object.values(DRAFT_STORES)) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "key" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null); // private mode / storage blocked: the exam still works online, just without the offline copy
    }
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, store: string = STORE): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = fn(db.transaction(store, mode).objectStore(store));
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
  for (const p of ((await run("readonly", (s) => s.getAll(), PRELOADS)) as OfflinePreload[] | null) ?? []) {
    if (Date.now() - p.fetchedAt >= PRELOAD_TTL_MS) await run("readwrite", (s) => s.delete(p.key), PRELOADS);
  }
  const all = (await run("readonly", (s) => s.getAll())) as OfflineExamRecord[] | null;
  for (const r of all ?? []) if (Date.now() - r.savedAt >= OFFLINE_MAX_AGE_MS) await deleteRecord(r.key);
}

/** Sign-out on a shared computer: nothing about anyone's exam stays behind. */
export async function clearAllExamData() {
  await run("readwrite", (s) => s.clear());
  await run("readwrite", (s) => s.clear(), PRELOADS);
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

// ---------------------------------------------------------------------------------------------------------------
// Lab pre-loading (owner switch). A paper downloaded while the sitting was open, kept for a short time only.
// ---------------------------------------------------------------------------------------------------------------
export interface OfflinePreload {
  key: string;
  userId: string;
  examId: string;
  batchId: string;
  exam: ExamData; // original question order, no answer keys
  settings: ShuffleSettings;
  contentHash: string;
  fetchedAt: number;
}

const preloadKey = (userId: string, examId: string, batchId: string) => `${userId}:${examId}:${batchId}`;

export async function findPreload(userId: string, examId: string, batchId: string): Promise<OfflinePreload | null> {
  const p = (await run("readonly", (s) => s.get(preloadKey(userId, examId, batchId)), PRELOADS)) as OfflinePreload | null | undefined;
  return p && Date.now() - p.fetchedAt < PRELOAD_TTL_MS ? p : null;
}

export async function deletePreloadsFor(userId: string, examId: string) {
  const all = ((await run("readonly", (s) => s.getAll(), PRELOADS)) as OfflinePreload[] | null) ?? [];
  for (const p of all) if (p.userId === userId && p.examId === examId) await run("readwrite", (s) => s.delete(p.key), PRELOADS);
}

/** Asks the server for the paper of an OPEN sitting and keeps it for a few minutes. Quietly does nothing when pre-loading is switched off. */
export async function preloadExam(userId: string, examId: string, batchId: string) {
  try {
    if (await findPreload(userId, examId, batchId)) return;
    if (sessionStorage.getItem("cbt-preload-off") === "1") return;
    const res = await fetch("/api/exam-sessions/prefetch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ examId, batchId }), cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (data.enabled === false) {
      sessionStorage.setItem("cbt-preload-off", "1"); // switched off by the platform: stop asking this visit
      return;
    }
    if (!res.ok || !data.exam) return;
    await run("readwrite", (s) => s.put({ key: preloadKey(userId, examId, batchId), userId, examId, batchId, exam: data.exam, settings: data.settings, contentHash: data.contentHash, fetchedAt: Date.now() } satisfies OfflinePreload), PRELOADS);
  } catch {
    // pre-loading is a convenience only
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Teacher drafts made while offline. They hold the teacher's own work and stay until they have reached the server
// as DRAFTS (see lib/useOfflineDrafts.ts); sign-out does not delete unsent work. They are keyed by user, so another
// person signing in on the same computer never sees them.
// ---------------------------------------------------------------------------------------------------------------
export interface LocalDraft<T> {
  key: string;
  userId: string;
  payload: T;
  savedAt: number;
}

export async function saveLocalDraft<T>(kind: DraftKind, userId: string, payload: T) {
  const key = `${userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  await run("readwrite", (s) => s.put({ key, userId, payload, savedAt: Date.now() } satisfies LocalDraft<T>), DRAFT_STORES[kind]);
}

export async function listLocalDrafts<T>(kind: DraftKind, userId: string): Promise<LocalDraft<T>[]> {
  const all = ((await run("readonly", (s) => s.getAll(), DRAFT_STORES[kind])) as LocalDraft<T>[] | null) ?? [];
  return all.filter((d) => d.userId === userId).sort((a, b) => a.savedAt - b.savedAt);
}

export async function deleteLocalDraft(kind: DraftKind, key: string) {
  await run("readwrite", (s) => s.delete(key), DRAFT_STORES[kind]);
}
