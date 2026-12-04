import { NavLink, Outlet } from "react-router";
import { SignOutButton, useAuth } from "../features/auth";
import { en } from "../shared/i18n/en";
import { AccountGate } from "./AccountGate";
import { ClockWarning } from "./ClockWarning";
import { DemoBanner } from "./DemoBanner";
import { OfflineBanner } from "./OfflineBanner";
import { screensFor } from "./screens";

// The content column, centred: narrow on a phone, wider on a desktop.
const column = "mx-auto w-full max-w-[480px] md:max-w-[720px]";

// The current screen is marked by a top bar and heavier text, not colour alone.
const linkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "flex min-h-14 items-center justify-center border-t-4 px-1 py-2 text-center text-sm wrap-anywhere",
    "focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent",
    isActive
      ? "border-accent bg-accent-soft font-bold text-accent"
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
        <div className="border-b border-line bg-surface">
          <div
            className={`${column} flex min-h-16 items-center justify-between gap-3 px-4 py-2`}
          >
            <div className="min-w-0">
              <p className="text-lg font-bold text-accent">{en.appName}</p>
              {auth.status === "signed-in" && (
                <p className="text-sm">{en.admin.staff.roles[auth.role]}</p>
              )}
            </div>
            {auth.status === "signed-in" && <SignOutButton />}
          </div>
        </div>
      </header>
      <main className={`${column} flex-1 px-4 pt-5 pb-8`}>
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
          <ul className={`${column} flex`}>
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
