import type { Role } from "../features/auth";
import { en } from "../shared/i18n/en";

export interface Screen {
  path: string;
  label: string;
  roles: readonly Role[];
}

const careStaff: readonly Role[] = ["caregiver", "supervisor"];
const admins: readonly Role[] = ["admin"];

// The one list behind both the navigation and the route guard (FR-02, D-031).
export const screens: readonly Screen[] = [
  { path: "/today", label: en.screens.today, roles: careStaff },
  { path: "/handover", label: en.screens.handover, roles: careStaff },
  { path: "/residents", label: en.screens.residents, roles: careStaff },
  { path: "/notifications", label: en.screens.notifications, roles: careStaff },
  { path: "/admin/staff", label: en.screens.staff, roles: admins },
  { path: "/admin/settings", label: en.screens.settings, roles: admins },
];

/** Where the installed app opens (the manifest's `start_url`). */
export const START_PATH = "/today";

export function screensFor(role: Role): Screen[] {
  return screens.filter((screen) => screen.roles.includes(role));
}

export function homePath(role: Role): string {
  return screensFor(role)[0]?.path ?? "/sign-in";
}
