import {
  Ban,
  Check,
  CircleDashed,
  CircleX,
  Clock,
  SkipForward,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { en } from "../../../shared/i18n/en";
import { formatDate } from "../../../shared/lib/time";
import { noticeOf, type BoardRow, type Status } from "../dose";

// A state is always text and an icon, never colour alone (AC-M07-4).
const ICONS: Record<Status, LucideIcon> = {
  scheduled: CircleDashed,
  due: Clock,
  overdue: TriangleAlert,
  missed: CircleX,
  given: Check,
  skipped: SkipForward,
  refused: Ban,
  recorded: Check,
  cancelled: Ban,
};

// Colour only helps: the word and the icon say the state.
const TONES: Record<Status, string> = {
  scheduled: "border-line bg-surface text-ink",
  due: "border-sky-800 bg-sky-50 text-sky-900",
  overdue: "border-orange-800 bg-orange-100 text-orange-950",
  missed: "border-danger bg-red-100 text-danger",
  given: "border-green-800 bg-green-50 text-green-900",
  skipped: "border-amber-800 bg-amber-50 text-amber-950",
  refused: "border-purple-800 bg-purple-50 text-purple-900",
  recorded: "border-ink bg-surface text-ink",
  cancelled: "border-ink bg-surface text-ink",
};

export function StatusBadge({ status }: { status: Status }) {
  const Icon = ICONS[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border-2 px-3 py-1 text-sm font-bold ${TONES[status]}`}
    >
      <Icon aria-hidden="true" size={18} />
      {en.doses.status[status]}
    </span>
  );
}

/** The stopped notice, or when the stop will be (D-060, D-068 d). */
export function StopNotice({ row, today }: { row: BoardRow; today: string }) {
  const notice = noticeOf(row, today);
  if (!notice) return null;
  const date = formatDate(notice.date);

  return notice.kind === "stopped" ? (
    <p className="mt-1 font-bold">
      {en.doses.stoppedNotice.replace("<date>", date)}
    </p>
  ) : (
    <p className="mt-1 text-sm">{en.doses.willStop.replace("<date>", date)}</p>
  );
}
