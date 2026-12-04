import { en } from "../shared/i18n/en";

// Shown unless explicitly turned off, so an unset variable never hides it (D-030).
// `app_settings.is_demo` is the authoritative flag; the banner does not read it yet.
const showDemoBanner = import.meta.env.VITE_DEMO_MODE !== "false";

export function DemoBanner() {
  if (!showDemoBanner) return null;

  return (
    <p className="bg-banner px-4 py-1 text-center text-xs font-bold tracking-widest text-banner-ink">
      {en.demoBanner}
    </p>
  );
}
