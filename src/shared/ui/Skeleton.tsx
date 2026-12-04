import { en } from "../i18n/en";

/**
 * The shape of what is coming, so the page does not jump. It does not move:
 * it is used on medication screens too. Screen readers hear "Loading...".
 */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" className="mt-3 flex flex-col gap-3">
      <span className="sr-only">{en.loading}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="rounded-2xl border border-line bg-surface p-4"
        >
          <div className="h-4 w-2/3 rounded bg-line" />
          <div className="mt-3 h-3 w-1/3 rounded bg-line" />
          <div className="mt-3 h-6 w-24 rounded-full bg-line" />
        </div>
      ))}
    </div>
  );
}
