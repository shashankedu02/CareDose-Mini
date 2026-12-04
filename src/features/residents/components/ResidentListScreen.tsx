import { useState } from "react";
import { Link } from "react-router";
import { en } from "../../../shared/i18n/en";
import { card, cardList, linkButton } from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import { useAuth } from "../../auth";
import { useResidents } from "../hooks/useResidents";
import { LoadProblem } from "./LoadProblem";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Users } from "lucide-react";

/** SC-04. Supervisors manage; caregivers read (D-045). */
export function ResidentListScreen() {
  const { auth } = useAuth();
  const manages = auth.status === "signed-in" && auth.role === "supervisor";
  const [showInactive, setShowInactive] = useState(false);
  const residents = useResidents(manages && showInactive);

  return (
    <Page title={en.screens.residents}>
      {manages && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <Link to="/residents/new" className={linkButton}>
            {en.residents.add}
          </Link>
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input
              type="checkbox"
              className="size-6 accent-accent"
              checked={showInactive}
              onChange={(event) => setShowInactive(event.target.checked)}
            />
            {en.residents.showInactive}
          </label>
        </div>
      )}

      {!residents.data ? (
        <LoadProblem
          loading={residents.isFetching}
          onRetry={() => void residents.refetch()}
        />
      ) : residents.data.length === 0 ? (
        <EmptyState icon={Users} text={en.residents.empty} />
      ) : (
        <ul className={cardList}>
          {residents.data.map((resident) => (
            <li key={resident.id}>
              <Link
                to={`/residents/${resident.id}`}
                className={`${card} flex min-h-14 items-center gap-4 wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
              >
                {/* Drawn by CSS, so it is never read out or copied as part of the name. */}
                <span
                  aria-hidden="true"
                  data-initial={resident.display_name
                    .replace(/^DEMO /, "")
                    .charAt(0)}
                  className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lg font-bold text-accent before:content-[attr(data-initial)]"
                />
                <span className="flex min-w-0 flex-col">
                  <span className="text-lg font-bold">
                    {resident.display_name}
                  </span>
                  {resident.room && (
                    <span className="text-sm">
                      {en.residents.room}: {resident.room}
                    </span>
                  )}
                  {!resident.active && (
                    <span className="text-sm font-bold">
                      {en.residents.inactive}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
