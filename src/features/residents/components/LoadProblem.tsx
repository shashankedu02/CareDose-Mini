import { en } from "../../../shared/i18n/en";
import { button } from "../../../shared/ui/classes";

interface Props {
  /** Still asking. Otherwise the request failed. */
  loading: boolean;
  onRetry: () => void;
}

/** What a residents screen shows while it has nothing to show. */
export function LoadProblem({ loading, onRetry }: Props) {
  if (loading) return <p role="status">{en.loading}</p>;

  return (
    <div className="flex flex-col items-start gap-3 py-2">
      <p role="alert">{en.residents.loadFailed}</p>
      <button type="button" className={button} onClick={onRetry}>
        {en.residents.retry}
      </button>
    </div>
  );
}
