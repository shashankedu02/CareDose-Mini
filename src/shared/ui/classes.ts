// Shared control styles. Touch targets are at least 48 px (NFR-01).
const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

// The one primary button. A link that acts as one looks the same.
export const button = `inline-flex min-h-12 min-w-12 items-center justify-center rounded-lg bg-accent px-5 text-base font-semibold text-white shadow-sm disabled:opacity-60 ${focus}`;

export const quietButton = `inline-flex min-h-12 min-w-12 items-center justify-center rounded-lg border border-accent bg-surface px-4 text-sm font-semibold text-accent disabled:opacity-60 ${focus}`;

export const linkButton = button;

export const textLink = `inline-flex min-h-12 min-w-12 items-center font-semibold text-accent underline ${focus}`;

export const field = `mt-1 min-h-12 w-full rounded-lg border border-ink bg-surface px-3 aria-invalid:border-2 aria-invalid:border-danger ${focus}`;

// One box for one thing: a dose, a resident, a prescription, a form.
export const card =
  "rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_3px_rgb(7_47_46/0.07)]";

// One size for every section heading in the app.
export const sectionTitle = "text-lg font-bold tracking-tight";

// For what should be reachable but not shout, such as Sign out.
export const ghostButton = `inline-flex min-h-12 min-w-12 items-center justify-center rounded-lg px-3 text-sm font-semibold text-accent disabled:opacity-60 ${focus}`;

export const cardList = "mt-3 flex flex-col gap-3";
