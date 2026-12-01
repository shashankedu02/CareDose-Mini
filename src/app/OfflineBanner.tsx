import { WifiOff } from "lucide-react";
import { en } from "../shared/i18n/en";
import { useOnlineStatus } from "../shared/lib/useOnlineStatus";

export function OfflineBanner() {
  const online = useOnlineStatus();

  // The live region stays in the page so screen readers announce the change.
  return (
    <div role="status">
      {!online && (
        <p className="flex items-center gap-2 bg-offline px-4 py-2 text-sm font-semibold text-offline-ink">
          <WifiOff aria-hidden="true" className="size-5 shrink-0" />
          {en.offlineBanner}
        </p>
      )}
    </div>
  );
}
