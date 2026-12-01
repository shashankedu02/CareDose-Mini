import { useState } from "react";
import { Link } from "react-router";
import { en } from "../../../shared/i18n/en";
import { linkButton } from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import { useAuth } from "../../auth";
import { useResidents } from "../hooks/useResidents";
import { LoadProblem } from "./LoadProblem";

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
        <p className="py-3">{en.residents.empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {residents.data.map((resident) => (
            <li key={resident.id}>
              <Link
                to={`/residents/${resident.id}`}
                className="flex min-h-14 flex-col justify-center py-2 wrap-anywhere focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
              >
                <span className="font-semibold text-accent underline">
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
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
