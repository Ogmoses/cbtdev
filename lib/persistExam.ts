import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExamFormData } from "@/components/teacher/ExamBuilder";
import { enrollAssignedStudents } from "@/lib/enrollBatchStudents";
import { isNetworkError } from "@/lib/useOfflineDrafts";

/** Thrown when the very first write failed for lack of a connection: nothing reached the server, so it is safe to keep the form on the device and send it later. */
export class OfflineBeforeSave extends Error {
  constructor() {
    super("offline");
  }
}

/** Saves an exam (and its questions, batches and roster) to the server. Shared by the New exam page and offline-draft sync. */
export async function persistExamToServer(supabase: SupabaseClient, userId: string, data: ExamFormData, status: "draft" | "published"): Promise<void> {
  const { data: exam, error: examError } = await supabase
    .from("exams")
    .insert({
      title: data.title,
      subject_id: data.subjectId,
      class_id: data.classId,
      term_id: data.termId,
      created_by: userId,
      duration_minutes: data.durationMinutes,
      pass_mark: data.passMark,
      weight_percent: data.weightPercent,
      is_terminal: data.isTerminal,
      shuffle_questions: data.shuffleQuestions,
      shuffle_options: data.shuffleOptions,
      show_result_instantly: data.showResultInstantly,
      allow_review: data.allowReview,
      status,
    })
    .select("id")
    .single();
  if (examError || !exam) {
    if (isNetworkError(examError)) throw new OfflineBeforeSave();
    throw new Error(examError?.message ?? "Couldn't save the exam.");
  }

  if (data.questionIds.length > 0) {
    const { error: eqError } = await supabase.from("exam_questions").insert(data.questionIds.map((questionId, i) => ({ exam_id: exam.id, question_id: questionId, order_index: i })));
    if (eqError) throw new Error(eqError.message);
  }

  if (data.batches.length > 0) {
    const { data: insertedBatches, error: batchError } = await supabase
      .from("exam_batches")
      .insert(
        data.batches.map((b) => ({
          exam_id: exam.id,
          label: b.label,
          starts_at: new Date(b.startsAt).toISOString(),
          ends_at: new Date(b.endsAt).toISOString(),
          lab_room: b.labRoom || null,
          stays_open: !!b.staysOpen,
        })),
      )
      .select("id");
    if (batchError) throw new Error(batchError.message);

    const draftToReal = new Map(data.batches.map((b, i) => [b.id, insertedBatches?.[i]?.id]));
    const realAssignments: Record<string, string> = {};
    for (const [studentId, draftBatchId] of Object.entries(data.studentAssignments)) {
      const realBatchId = draftToReal.get(draftBatchId);
      if (realBatchId) realAssignments[studentId] = realBatchId;
    }
    await enrollAssignedStudents(realAssignments);
  }
}
