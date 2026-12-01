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

const ALARM: ReadonlySet<Status> = new Set(["overdue", "missed"]);

export function StatusBadge({ status }: { status: Status }) {
  const Icon = ICONS[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border-2 px-2 py-1 text-sm font-bold ${
        ALARM.has(status) ? "border-danger text-danger" : "border-ink"
      }`}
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
