import { en } from "../shared/i18n/en";

// Shown unless explicitly turned off, so an unset variable never hides it.
// T-010 switches to app_settings.is_demo, which is the authoritative flag.
const showDemoBanner = import.meta.env.VITE_DEMO_MODE !== "false";

export function DemoBanner() {
  if (!showDemoBanner) return null;

  return (
    <aside
      aria-label={en.demoBanner}
      className="bg-banner px-4 py-2 text-center text-sm font-semibold text-banner-ink"
    >
      {en.demoBanner}
    </aside>
  );
}
