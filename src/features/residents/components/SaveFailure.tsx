import { en } from "../../../shared/i18n/en";
import { mapRpcError } from "../../../shared/lib/map-rpc-error";

/**
 * Why a save failed. Without a known error code nothing says whether it was
 * saved, and `create_resident` would add a second resident (D-039).
 */
export function SaveFailure({ error }: { error: unknown }) {
  const message = error ? mapRpcError(error) : null;

  return (
    <div role="alert">
      {message && (
        <p className="font-semibold text-danger">
          {message}
          {message === en.genericError && ` ${en.residents.checkBeforeRetry}`}
        </p>
      )}
    </div>
  );
}
