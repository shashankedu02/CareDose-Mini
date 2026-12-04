import { en } from "../../../shared/i18n/en";
import { mapRpcError } from "../../../shared/lib/map-rpc-error";
import { button } from "../../../shared/ui/classes";
import { Skeleton } from "../../../shared/ui/Skeleton";

/** What a screen shows while it has nothing to show. */
export function LoadProblem({
  loading,
  onRetry,
}: {
  loading: boolean;
  onRetry: () => void;
}) {
  if (loading) return <Skeleton />;

  return (
    <div className="flex flex-col items-start gap-3 py-2">
      <p role="alert">{en.prescriptions.loadFailed}</p>
      <button type="button" className={button} onClick={onRetry}>
        {en.prescriptions.retry}
      </button>
    </div>
  );
}

/**
 * Why a save failed. Without a known error code nothing says whether it was
 * saved, so the supervisor is told to look before trying again.
 */
export function SaveFailure({ error }: { error: unknown }) {
  const message = error ? mapRpcError(error) : null;

  return (
    <div role="alert">
      {message && (
        <p className="font-semibold text-danger">
          {message}
          {message === en.genericError &&
            ` ${en.prescriptions.checkBeforeRetry}`}
        </p>
      )}
    </div>
  );
}

/** A label and its value, shown as written. */
export function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-semibold whitespace-pre-wrap wrap-anywhere">
        {value}
      </dd>
    </div>
  );
}
