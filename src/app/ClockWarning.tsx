import { TriangleAlert } from "lucide-react";
import { en } from "../shared/i18n/en";
import { useClockCheck } from "./useClockCheck";

export function ClockWarning() {
  const clockIsWrong = useClockCheck();

  return (
    <div role="status">
      {clockIsWrong && (
        <p className="flex items-center gap-2 bg-warning px-4 py-2 text-sm font-semibold text-warning-ink">
          <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
          {en.clockWarning}
        </p>
      )}
    </div>
  );
}
