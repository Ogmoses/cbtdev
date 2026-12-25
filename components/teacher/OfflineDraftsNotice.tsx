import { CloudOff } from "lucide-react";

/** Shown while drafts made offline are still waiting on this device. */
export default function OfflineDraftsNotice({ count, noun }: { count: number; noun: "question" | "exam" }) {
  if (count <= 0) return null;
  return (
    <div className="mb-4 flex items-start gap-2.5 rounded-lg bg-amber-50 px-4 py-3 text-[12.5px] leading-relaxed text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
      <CloudOff size={16} className="mt-0.5 shrink-0" />
      <p>
        {count} {noun}
        {count === 1 ? "" : "s"} saved on this device. {count === 1 ? "It" : "They"} will be saved as {count === 1 ? "a draft" : "drafts"} as soon as you are back online. Nothing is published automatically.
      </p>
    </div>
  );
}
