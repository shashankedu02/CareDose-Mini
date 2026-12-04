import type { LucideIcon } from "lucide-react";

/** What a list shows when there is nothing in it. */
export function EmptyState({
  icon: Icon,
  text,
}: {
  icon: LucideIcon;
  text: string;
}) {
  return (
    <div className="mt-3 flex items-center gap-4 rounded-2xl border border-dashed border-line bg-surface p-5">
      <span
        aria-hidden="true"
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"
      >
        <Icon size={24} />
      </span>
      <p className="min-w-0 font-semibold">{text}</p>
    </div>
  );
}
