"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Loader2, CheckCircle2 } from "lucide-react";
import ExamInterface, { type AnswersMap, type ExamData } from "@/components/exam/ExamInterface";
import { useAuthUser } from "@/lib/useAuthUser";
import { createClient } from "@/lib/supabase/client";
import { ServerClock, type ClockAnchor } from "@/lib/serverClock";
import { deletePreloadsFor, deleteRecord, findActiveRecord, findPreload, primeOfflineShell, purgeStale, recordKey, saveRecord } from "@/lib/examOffline";
import { applyShuffle } from "@/lib/examPayload";

/** A network failure (as opposed to the server saying no): the answers stay on this device and are sent when the connection returns. */
const offlineError = () => Object.assign(new Error("offline"), { offline: true as const });

/** Persistent per-browser id — lets the start endpoint tell "same computer, reloading" from "different computer, trying to log in too". */
function getDeviceFingerprint(): string {
  const key = "cbt-device-id";
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    window.localStorage.setItem(key, id);
  }
  return id;
}

/** Holds the useSearchParams() call — needs a Suspense boundary above it, see the default export below. */
function StudentExamContent() {
  const params = useParams<{ examId: string }>();
  const searchParams = useSearchParams();
  const batchId = searchParams.get("batch") ?? "";
  const router = useRouter();
  const authUser = useAuthUser();

  const [state, setState] = useState<"loading" | "error" | "ready" | "submitted">("loading");
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<{
    sessionId: string;
    exam: ExamData;
    existingAnswers: AnswersMap;
    secondsLeft?: number;
    deadlineAt?: string;
    clockAnchor?: ClockAnchor;
    pendingSubmit?: boolean;
    savedName?: string;
  } | null>(null);
  const userIdRef = useRef<string | null>(null);
  const [submissionResult, setSubmissionResult] = useState<{
    showResultInstantly: boolean;
    allowReview: boolean;
    objectiveScore: number;
    maxScore: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      void purgeStale(); // nothing older than 24 hours is kept on this device
      userIdRef.current = (await createClient().auth.getSession().catch(() => null))?.data.session?.user.id ?? null;
      const userId = userIdRef.current;

      // Carry on from the copy on this device (no connection, or this exam was already handed in while offline).
      const carryOnFromDevice = async (): Promise<boolean> => {
        const rec = userId ? await findActiveRecord(userId, params.examId) : null;
        if (!rec || cancelled) return false;
        const left = Math.max(0, Math.ceil((new Date(rec.deadlineAt).getTime() - new ServerClock(rec.clock).now()) / 1000));
        setSession({ sessionId: rec.sessionId, exam: rec.exam, existingAnswers: rec.answers, secondsLeft: left, deadlineAt: rec.deadlineAt, clockAnchor: rec.clock, pendingSubmit: rec.pendingSubmit, savedName: rec.studentName });
        setState("ready");
        return true;
      };

      try {
        // A paper pre-loaded while this sitting was open (owner switch): tell the server we already have it.
        const pre = userId ? await findPreload(userId, params.examId, batchId) : null;
        const res = await fetch("/api/exam-sessions/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ examId: params.examId, batchId, deviceFingerprint: getDeviceFingerprint(), preloadHash: pre?.contentHash }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          // e.g. "already submitted" because our offline submit actually got through: let the saved copy finish the job.
          const rec = userId ? await findActiveRecord(userId, params.examId) : null;
          if (rec?.pendingSubmit && (await carryOnFromDevice())) return;
          setError(data.error ?? "Couldn't start this exam.");
          setState("error");
          return;
        }
        const anchor: ClockAnchor = { serverMs: data.serverTime ?? Date.now(), wallMs: Date.now() };
        // Lite reply: the server sent only what is personal; put the paper into this session's order, as the server would have.
        const paper: ExamData | null = data.preloaded && pre ? applyShuffle(pre.exam, data.sessionId, data.shuffle ?? pre.settings) : data.exam;
        if (!paper) throw new Error("no paper");
        setSession({ ...data, exam: paper, clockAnchor: anchor });
        setState("ready");
        if (userId && data.deadlineAt) {
          // Keep a copy of the running exam on this device so a dropped connection can't stop it.
          await saveRecord({ key: recordKey(userId, params.examId, data.sessionId), userId, examId: params.examId, sessionId: data.sessionId, batchId, studentName: "", exam: paper, answers: data.existingAnswers ?? {}, deadlineAt: data.deadlineAt, clock: anchor, pendingSubmit: false, savedAt: Date.now() });
          void primeOfflineShell();
        }
      } catch {
        if (cancelled) return;
        if (await carryOnFromDevice()) return;
        setError("Couldn't reach the server. Check your network connection and reload.");
        setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAutoSave = async (answers: AnswersMap) => {
    if (!session) return;
    let res: Response;
    try {
      res = await fetch("/api/exam-sessions/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.sessionId, answers }),
      });
    } catch {
      throw offlineError();
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error ?? "Autosave failed"), { code: data.code as string | undefined });
    return { serverTime: data.serverTime as number | undefined };
  };

  /** Keeps the device copy current (answers, clock, whether a submit is waiting). Runs before every network call. */
  const handleSnapshot = useCallback(
    (answers: AnswersMap, clock: ClockAnchor | null, pendingSubmit: boolean) => {
      const userId = userIdRef.current;
      if (!session || !userId || !session.deadlineAt) return;
      void saveRecord({ key: recordKey(userId, params.examId, session.sessionId), userId, examId: params.examId, sessionId: session.sessionId, batchId, studentName: authUser?.fullName ?? session.savedName ?? "", exam: session.exam, answers, deadlineAt: session.deadlineAt, clock: clock ?? session.clockAnchor ?? { serverMs: Date.now(), wallMs: Date.now() }, pendingSubmit, savedAt: Date.now() });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, authUser?.fullName],
  );

  const handleSubmit = async (answers: AnswersMap) => {
    if (!session) return;
    let res: Response;
    try {
      res = await fetch("/api/exam-sessions/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.sessionId, answers }),
      });
    } catch {
      throw offlineError();
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error ?? "Couldn't submit your exam. Your answers are still saved — try again.");
    }
    // Was previously discarded entirely — the endpoint has always computed
    // showResultInstantly correctly, but nothing here ever looked at it, so
    // every submission silently redirected the same way regardless of the
    // exam's setting.
    // Confirmed by the server: nothing about this exam needs to stay on this device any more.
    if (userIdRef.current) {
      await deleteRecord(recordKey(userIdRef.current, params.examId, session.sessionId));
      await deletePreloadsFor(userIdRef.current, params.examId);
    }
    setSubmissionResult({
      showResultInstantly: !!data.showResultInstantly,
      allowReview: !!data.allowReview,
      objectiveScore: data.objectiveScore ?? 0,
      maxScore: data.maxScore ?? 0,
    });
    setState("submitted");
  };

  if (state === "loading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-cream-50 dark:bg-[#101114]">
        <Loader2 size={22} className="animate-spin text-crimson-600" />
        <p className="text-[13px] text-ink/50 dark:text-white/50">Starting your exam…</p>
      </div>
    );
  }

  if (state === "error" || !session) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-cream-50 dark:bg-[#101114] px-6 text-center">
        <AlertTriangle size={24} className="text-crimson-600" />
        <p className="max-w-sm text-[14px] text-ink dark:text-white">{error}</p>
        <button onClick={() => router.push("/student")} className="mt-2 rounded-lg bg-crimson-600 px-4 py-2.5 text-[13px] font-semibold text-on-crimson hover:bg-crimson-700">
          Back to Exam Launchpad
        </button>
      </div>
    );
  }

  if (state === "submitted" && submissionResult) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-cream-50 dark:bg-[#101114] px-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success/10 text-success">
          <CheckCircle2 size={28} />
        </div>
        <p className="text-[15px] font-semibold text-ink dark:text-white">Exam submitted</p>
        {submissionResult.showResultInstantly ? (
          <>
            <p className="text-[13px] text-ink/50 dark:text-white/50">Your score</p>
            <p className="font-display text-[32px] font-bold text-crimson-600">
              {submissionResult.objectiveScore}/{submissionResult.maxScore}
            </p>
          </>
        ) : (
          <p className="max-w-sm text-[13.5px] leading-relaxed text-ink/60 dark:text-white/60">
            Your answers are recorded. Your teacher will publish your result once it's ready.
          </p>
        )}
        <button onClick={() => router.push("/student")} className="mt-3 rounded-lg bg-crimson-600 px-4 py-2.5 text-[13px] font-semibold text-on-crimson hover:bg-crimson-700">
          Back to Exam Launchpad
        </button>
        {submissionResult.allowReview && (
          <button
            onClick={() => router.push(`/student/exam/${params.examId}/review`)}
            className="rounded-lg border border-black/10 dark:border-white/15 px-4 py-2.5 text-[13px] font-medium text-ink/70 dark:text-white/70 hover:bg-black/5"
          >
            Review your answers
          </button>
        )}
      </div>
    );
  }

  return (
    <ExamInterface
      exam={session.exam}
      sessionId={session.sessionId}
      studentName={authUser?.fullName || session.savedName || ""}
      initialAnswers={session.existingAnswers}
      initialSecondsLeft={session.secondsLeft}
      deadlineAt={session.deadlineAt}
      clockAnchor={session.clockAnchor}
      onLocalSnapshot={handleSnapshot}
      initialPendingSubmit={session.pendingSubmit}
      onAutoSave={handleAutoSave}
      onSubmit={handleSubmit}
    />
  );
}

export default function StudentExamPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-cream-50 dark:bg-[#101114]">
          <Loader2 size={22} className="animate-spin text-crimson-600" />
        </div>
      }
    >
      <StudentExamContent />
    </Suspense>
  );
}
