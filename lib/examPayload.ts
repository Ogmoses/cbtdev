import { seededShuffle } from "@/lib/shuffle";
import type { ExamData } from "@/components/exam/ExamInterface";

/** The exam's own shuffle settings. */
export interface ShuffleSettings {
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

/**
 * Puts the exam into THIS student's order. The seed is the session id, so the server (normal start) and the device
 * (a pre-loaded paper) always produce the identical order for the same session.
 */
export function applyShuffle(exam: ExamData, seed: string, s: ShuffleSettings): ExamData {
  let questions = exam.questions;
  if (s.shuffleQuestions) questions = seededShuffle(questions, seed);
  if (s.shuffleOptions) questions = questions.map((q) => (q.options ? { ...q, options: seededShuffle(q.options, seed + q.id) } : q));
  return { ...exam, questions };
}

/** A short fingerprint of the paper's content, to tell whether a pre-loaded copy is still exactly what the server would send. */
export function contentHash(exam: ExamData): string {
  const text = JSON.stringify(exam);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16) + ":" + text.length;
}
