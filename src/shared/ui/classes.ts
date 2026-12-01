// Shared control styles. Touch targets are at least 48 px (NFR-01).
const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export const button = `min-h-12 rounded-md bg-accent px-4 font-semibold text-white disabled:opacity-60 ${focus}`;

export const quietButton = `min-h-12 min-w-12 rounded-md border border-accent px-3 text-sm font-semibold text-accent disabled:opacity-60 ${focus}`;

export const linkButton = `inline-flex min-h-12 items-center justify-center rounded-md bg-accent px-4 font-semibold text-white ${focus}`;

export const textLink = `inline-flex min-h-12 min-w-12 items-center font-semibold text-accent underline ${focus}`;

export const field = `mt-1 min-h-12 w-full rounded-md border border-ink bg-surface px-3 aria-invalid:border-2 aria-invalid:border-danger ${focus}`;
