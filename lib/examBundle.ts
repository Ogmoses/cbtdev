import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExamData, ExamQuestion } from "@/components/exam/ExamInterface";
import type { ShuffleSettings } from "@/lib/examPayload";

/**
 * Server-only. The exam as students see it, in its ORIGINAL question order and with no answer keys
 * (is_correct is deliberately never selected), plus its shuffle settings. Used by both /start and /prefetch so a
 * pre-loaded paper is byte-for-byte what a normal start would send.
 */
export async function buildCanonicalExam(
  admin: SupabaseClient,
  schoolId: string,
  exam: { id: string; title: string; duration_minutes: number; subjects?: unknown },
): Promise<{ exam: ExamData; settings: ShuffleSettings }> {
  const [{ data: examQuestions }, { data: examSettings }] = await Promise.all([
    admin
      .from("exam_questions")
      .select("order_index, questions(id, type, prompt, image_url, points, question_options(id, option_text, order_index))")
      .eq("exam_id", exam.id)
      .eq("school_id", schoolId)
      .order("order_index"),
    admin.from("exams").select("shuffle_questions, shuffle_options").eq("id", exam.id).eq("school_id", schoolId).single(),
  ]);

  const questions: ExamQuestion[] = (examQuestions ?? []).map((eq: any) => ({
    id: eq.questions.id,
    type: eq.questions.type,
    prompt: eq.questions.prompt,
    imageUrl: eq.questions.image_url,
    points: eq.questions.points,
    options: eq.questions.question_options
      ?.sort((a: any, b: any) => a.order_index - b.order_index)
      .map((o: any) => ({ id: o.id, text: o.option_text })),
  }));

  const subjects = exam.subjects as { name?: string } | { name?: string }[] | null | undefined;
  const subjectName = (Array.isArray(subjects) ? subjects[0]?.name : subjects?.name) ?? "";
  return {
    exam: { id: exam.id, title: exam.title, subjectName, durationMinutes: exam.duration_minutes, questions },
    settings: { shuffleQuestions: !!examSettings?.shuffle_questions, shuffleOptions: !!examSettings?.shuffle_options },
  };
}
