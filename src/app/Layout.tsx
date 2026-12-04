import {
  Bell,
  CalendarCheck,
  ClipboardList,
  HeartPulse,
  Settings,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router";
import { SignOutButton, useAuth } from "../features/auth";
import { en } from "../shared/i18n/en";
import { AccountGate } from "./AccountGate";
import { ClockWarning } from "./ClockWarning";
import { DemoBanner } from "./DemoBanner";
import { OfflineBanner } from "./OfflineBanner";
import { screensFor } from "./screens";
import "./pages/landing.css";

// The content column, centred: narrow on a phone, wider on a desktop.
const column = "mx-auto w-full max-w-[480px] md:max-w-[720px]";

// Beside each word, never instead of it.
const icons: Record<string, LucideIcon> = {
  "/today": CalendarCheck,
  "/handover": ClipboardList,
  "/residents": Users,
  "/notifications": Bell,
  "/admin/staff": UserCog,
  "/admin/settings": Settings,
};

// The current screen is marked by a top bar and heavier text, not colour alone.
const linkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "flex min-h-16 flex-col items-center justify-center gap-1 border-t-4 py-1.5 text-center text-xs",
    "focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent",
    isActive
      ? "border-accent bg-accent-soft font-bold text-accent"
      : "border-transparent text-muted",
  ].join(" ");

function TabIcon({ path }: { path: string }) {
  const Icon = icons[path];
  return Icon ? <Icon aria-hidden="true" size={22} /> : null;
}

export function Layout() {
  const { auth } = useAuth();
  const { pathname } = useLocation();
  // Looks only: signing in has the public page's green ground and width. Every
  // other screen, and every other account state, keeps the plain shell.
  const front = auth.status === "signed-out" && pathname === "/sign-in";
  const bar = front ? "mx-auto w-full max-w-5xl" : column;

  return (
    <div className={`flex min-h-dvh flex-col ${front ? "lp-hero" : ""}`}>
      <header>
        <DemoBanner />
        <OfflineBanner />
        <ClockWarning />
        <div
          className={front ? "text-white" : "border-b border-line bg-surface"}
        >
          <div
            className={`${bar} flex min-h-16 items-center justify-between gap-3 px-4 py-2`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-white ${front ? "bg-white/15" : "bg-accent"}`}
              >
                <HeartPulse size={22} />
              </span>
              <div className="min-w-0">
                <p className="text-lg leading-tight font-bold">{en.appName}</p>
                {auth.status === "signed-in" && (
                  <p className="text-sm leading-tight text-muted">
                    {en.admin.staff.roles[auth.role]}
                  </p>
                )}
              </div>
            </div>
            {auth.status === "signed-in" && <SignOutButton />}
          </div>
        </div>
      </header>
      <main
        className={
          front
            ? `${bar} flex flex-1 items-center px-4 pt-6 pb-10`
            : `${column} flex-1 px-4 pt-5 pb-8`
        }
      >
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
                  <TabIcon path={screen.path} />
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
