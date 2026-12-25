"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/components/layout/DashboardLayout";
import ExamBuilder, { type ExamFormData } from "@/components/teacher/ExamBuilder";
import { createClient } from "@/lib/supabase/client";
import { useAuthUser, signOutAndRedirect } from "@/lib/useAuthUser";
import { useTeacherExamFormData } from "@/lib/useTeacherExamFormData";
import { persistExamToServer, OfflineBeforeSave } from "@/lib/persistExam";
import { saveLocalDraft } from "@/lib/examOffline";
import PageLoading from "@/components/layout/PageLoading";

export default function NewExamPage() {
  const router = useRouter();
  const authUser = useAuthUser();
  const supabase = createClient();
  const { subjects, classes, terms, questionBank, studentsByClass, loading } = useTeacherExamFormData(authUser?.id);

  // "Reuse" on an exam with real activity duplicates it into a fresh one
  // here rather than editing in place — everything about the exam
  // carries over (title, settings, questions) except the schedule, since
  // a duplicate is inherently a new round that needs its own batch(es).
  const [duplicateInitial, setDuplicateInitial] = useState<Partial<ExamFormData> | undefined>(undefined);
  const [loadingDuplicate, setLoadingDuplicate] = useState(false);

  useEffect(() => {
    const duplicateFromId = new URLSearchParams(window.location.search).get("duplicateFrom");
    if (!duplicateFromId) return;
    setLoadingDuplicate(true);
    (async () => {
      const [{ data: exam }, { data: eqRows }] = await Promise.all([
        supabase.from("exams").select("*").eq("id", duplicateFromId).single(),
        supabase.from("exam_questions").select("question_id, order_index").eq("exam_id", duplicateFromId).order("order_index"),
      ]);
      if (exam) {
        setDuplicateInitial({
          title: `${exam.title} (Copy)`,
          subjectId: exam.subject_id,
          classId: exam.class_id,
          termId: exam.term_id,
          durationMinutes: exam.duration_minutes,
          passMark: exam.pass_mark,
          weightPercent: exam.weight_percent,
          shuffleQuestions: exam.shuffle_questions,
          shuffleOptions: exam.shuffle_options,
          showResultInstantly: exam.show_result_instantly,
          allowReview: exam.allow_review,
          isTerminal: exam.is_terminal,
          questionIds: (eqRows ?? []).map((r) => r.question_id),
          batches: [],
        });
      }
      setLoadingDuplicate(false);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const persistExam = async (data: ExamFormData, status: "draft" | "published") => {
    if (!authUser) return;
    try {
      await persistExamToServer(supabase, authUser.id, data, status);
    } catch (e) {
      if (!(e instanceof OfflineBeforeSave)) throw e;
      // No connection. Publishing needs one; a draft is kept on this device and saved as a draft when the connection returns.
      if (status === "published") throw new Error("You're offline. Publishing needs a connection, so save it as a draft now and publish once you're back online.");
      await saveLocalDraft("exam", authUser.id, data);
      router.push("/teacher/exams");
      return;
    }

    // Publishing shows its own toast inside ExamBuilder before this fires;
    // a draft save has no equivalent affirmation, so it goes straight back
    // rather than lingering with no feedback either way.
    if (status === "published") {
      setTimeout(() => router.push("/teacher/exams"), 1400);
    } else {
      router.push("/teacher/exams");
    }
  };

  return (
    <DashboardLayout role="teacher" pageTitle="New exam" userName={authUser?.fullName ?? ""} onLogout={() => signOutAndRedirect(router)}>
      {loading || loadingDuplicate ? <PageLoading /> : (
        <ExamBuilder
          subjects={subjects}
          classes={classes}
          terms={terms}
          questionBank={questionBank}
          studentsByClass={studentsByClass}
          initial={duplicateInitial}
          onSaveDraft={(data) => persistExam(data, "draft")}
          onPublish={(data) => persistExam(data, "published")}
        />
      )}
    </DashboardLayout>
  );
}
