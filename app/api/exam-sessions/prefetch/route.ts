import { NextRequest, NextResponse } from "next/server";
import { getCallerContext } from "@/lib/auth/callerContext";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlatformFlags } from "@/lib/platformFlags";
import { batchState } from "@/lib/batchWindow";
import { buildCanonicalExam } from "@/lib/examBundle";
import { contentHash } from "@/lib/examPayload";

/**
 * POST /api/exam-sessions/prefetch   body: { examId, batchId }
 * Lets a student's computer download the paper BEFORE tapping "Enter exam" (lab Wi-Fi friendly). Strictly gated:
 *   - the platform owner's "lab pre-loading" switch must be on;
 *   - the sitting's window must be OPEN right now (nothing is ever sent ahead of the window opening);
 *   - the student must be on that sitting's roster and not have finished the exam already.
 * It sends exactly what /start would: question text and options only, never answer keys, in the original order.
 * The device keeps it for a short time only (see lib/examOffline.ts) and wipes it on sign-out or submit.
 */
export async function POST(req: NextRequest) {
  const { examId, batchId } = await req.json().catch(() => ({}));
  if (!examId || !batchId) return NextResponse.json({ error: "examId and batchId are required." }, { status: 400 });

  const flags = await getPlatformFlags();
  if (!flags.labPreload) return NextResponse.json({ enabled: false }, { status: 200 });

  const guard = await getCallerContext({ roles: ["student"] });
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
  const { ctx } = guard;
  const admin = createAdminClient();

  const { data: exam } = await admin.from("exams").select("id, title, duration_minutes, status, subjects(name)").eq("id", examId).eq("school_id", ctx.schoolId).maybeSingle();
  if (!exam || exam.status !== "published") return NextResponse.json({ error: "This exam isn't available." }, { status: 403 });

  const { data: batch } = await admin.from("exam_batches").select("id, starts_at, ends_at, stays_open, closed_at").eq("id", batchId).eq("exam_id", examId).eq("school_id", ctx.schoolId).maybeSingle();
  if (!batch) return NextResponse.json({ error: "Batch not found for this exam." }, { status: 404 });
  if (batchState(batch) !== "open") return NextResponse.json({ error: "This sitting isn't open." }, { status: 403 });

  const { data: assignment } = await admin.from("batch_students").select("student_id").eq("batch_id", batchId).eq("student_id", ctx.userId).eq("school_id", ctx.schoolId).maybeSingle();
  if (!assignment) return NextResponse.json({ error: "You aren't assigned to this batch." }, { status: 403 });

  const { data: existing } = await admin.from("student_exam_sessions").select("status").eq("exam_id", examId).eq("student_id", ctx.userId).eq("school_id", ctx.schoolId).maybeSingle();
  if (existing && existing.status !== "active") return NextResponse.json({ error: "You have already finished this exam." }, { status: 409 });

  const { exam: canonical, settings } = await buildCanonicalExam(admin, ctx.schoolId, exam);
  return NextResponse.json({ enabled: true, exam: canonical, settings, contentHash: contentHash(canonical) }, { headers: { "Cache-Control": "no-store" } });
}
