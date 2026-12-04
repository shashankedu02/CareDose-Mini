import { BellOff } from "lucide-react";
import { en } from "../../shared/i18n/en";
import { card } from "../../shared/ui/classes";
import { Page } from "../../shared/ui/Page";

/** Says plainly that nothing is sent yet, and where to look instead. */
export function NotificationsPage() {
  return (
    <Page title={en.screens.notifications}>
      <div className={`${card} mt-4 flex gap-4`}>
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"
        >
          <BellOff size={24} />
        </span>
        <p className="min-w-0 self-center font-semibold">
          {en.notifications.notBuilt}
        </p>
      </div>
    </Page>
  );
}
