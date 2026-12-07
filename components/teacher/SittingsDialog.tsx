"use client";

import { useEffect, useState } from "react";
import { X, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import BatchWindowControls, { type SittingRow } from "@/components/teacher/BatchWindowControls";

/** Opens an exam's sittings from My exams so the teacher can close, reopen or extend them. */
export default function SittingsDialog({ examId, title, onClose, onChanged }: { examId: string; title: string; onClose: () => void; onChanged?: () => void }) {
  const [rows, setRows] = useState<SittingRow[] | null>(null);

  useEffect(() => {
    createClient()
      .from("exam_batches")
      .select("id, label, starts_at, ends_at, stays_open, closed_at")
      .eq("exam_id", examId)
      .order("starts_at")
      .then(({ data }) => setRows((data ?? []) as SittingRow[]));
  }, [examId]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-background-muted p-4 dark:bg-[#101114] sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[16px] font-semibold text-ink dark:text-white">Exam window</h2>
            <p className="truncate text-[12.5px] text-ink/55 dark:text-white/55">{title}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-ink/50 hover:bg-black/5 dark:text-white/50 dark:hover:bg-white/10"><X size={18} /></button>
        </div>
        {rows === null ? (
          <div className="flex justify-center py-10"><Loader2 className="animate-spin text-ink/40" size={20} /></div>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-ink/50 dark:text-white/50">This exam has no sittings yet.</p>
        ) : (
          <BatchWindowControls sittings={rows} onChanged={onChanged} />
        )}
      </div>
    </div>
  );
}
