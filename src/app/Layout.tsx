import { NavLink, Outlet } from "react-router";
import { SignOutButton, useAuth } from "../features/auth";
import { en } from "../shared/i18n/en";
import { AccountGate } from "./AccountGate";
import { ClockWarning } from "./ClockWarning";
import { DemoBanner } from "./DemoBanner";
import { OfflineBanner } from "./OfflineBanner";
import { screensFor } from "./screens";

// The current screen is marked by a top bar and heavier text, not colour alone.
const linkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "flex min-h-14 items-center justify-center border-t-4 px-1 text-center text-sm",
    "focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent",
    isActive
      ? "border-accent font-bold text-accent"
      : "border-transparent text-ink",
  ].join(" ");

export function Layout() {
  const { auth } = useAuth();

  return (
    <div className="flex min-h-dvh flex-col">
      <header>
        <DemoBanner />
        <OfflineBanner />
        <ClockWarning />
        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <p className="text-sm font-semibold text-accent">{en.appName}</p>
          {auth.status === "signed-in" && <SignOutButton />}
        </div>
      </header>
      <main className="flex-1 p-4">
        <AccountGate>
          <Outlet />
        </AccountGate>
      </main>
      {auth.status === "signed-in" && (
        // After main in the page, so focus order matches what people see.
        <nav
          aria-label={en.navLabel}
          className="sticky bottom-0 border-t border-line bg-surface"
        >
          <ul className="flex">
            {screensFor(auth.role).map((screen) => (
              <li key={screen.path} className="min-w-0 flex-1">
                <NavLink to={screen.path} className={linkClass}>
                  {screen.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
