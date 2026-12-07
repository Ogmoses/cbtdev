import type { SupabaseClient } from "@supabase/supabase-js";
import { computeGradeLetter, type GradeBand } from "@/lib/grading";

/** The signed-in person's school grading scale (RLS already limits it to their own school). */
export async function fetchGradeBands(supabase: SupabaseClient): Promise<GradeBand[]> {
  const { data } = await supabase.from("grading_scale").select("min_score, max_score, grade_letter");
  return (data ?? []).map((r: { min_score: number; max_score: number; grade_letter: string }) => ({ minScore: r.min_score, maxScore: r.max_score, gradeLetter: r.grade_letter }));
}

/**
 * The grade to show. Uses the stored one when there is one; otherwise works it out from the score and the school's
 * scale (older results never had a grade saved). Rounds the percentage so a score like 69.6% can't fall between bands.
 */
export function gradeFor(stored: string | null | undefined, score: number, max: number, bands: GradeBand[]): string | null {
  if (stored) return stored;
  if (!max || max <= 0) return null;
  return computeGradeLetter(Math.round((score / max) * 100), bands);
}
