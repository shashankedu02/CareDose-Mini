import type { ReactNode } from "react";
import { Route, Routes } from "react-router";
import { SettingsScreen, StaffScreen } from "../features/admin";
import type { Role } from "../features/auth";
import {
  HandoverScreen,
  RecordSheetScreen,
  TodayScreen,
} from "../features/doses";
import {
  AddPrescriptionScreen,
  ReplacePrescriptionScreen,
  StopPrescriptionScreen,
} from "../features/prescriptions";
import {
  AddResidentScreen,
  EditResidentScreen,
  ResidentDetailScreen,
  ResidentListScreen,
} from "../features/residents";
import { Layout } from "./Layout";
import { HomeRedirect } from "./HomeRedirect";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { SignInPage } from "./pages/SignInPage";
import { RoleGuard } from "./RoleGuard";
import { screens } from "./screens";

// Screens that are built. The others show a heading until their task.
const built: Record<string, ReactNode> = {
  "/today": <TodayScreen />,
  "/handover": <HandoverScreen />,
  "/residents": <ResidentListScreen />,
  "/admin/settings": <SettingsScreen />,
  "/admin/staff": <StaffScreen />,
};

// Only supervisors may add or change residents; the database enforces it too.
const supervisors: readonly Role[] = ["supervisor"];
const careStaff: readonly Role[] = ["caregiver", "supervisor"];

const residentScreens = [
  // The record sheet opens from a row of Today (D-068).
  {
    path: "/today/:doseEventId",
    roles: careStaff,
    page: <RecordSheetScreen />,
  },
  { path: "/residents/new", roles: supervisors, page: <AddResidentScreen /> },
  {
    path: "/residents/:residentId",
    roles: careStaff,
    page: <ResidentDetailScreen />,
  },
  {
    path: "/residents/:residentId/edit",
    roles: supervisors,
    page: <EditResidentScreen />,
  },
  {
    path: "/residents/:residentId/prescriptions/new",
    roles: supervisors,
    page: <AddPrescriptionScreen />,
  },
  {
    path: "/residents/:residentId/prescriptions/:prescriptionId/replace",
    roles: supervisors,
    page: <ReplacePrescriptionScreen />,
  },
  {
    path: "/residents/:residentId/prescriptions/:prescriptionId/stop",
    roles: supervisors,
    page: <StopPrescriptionScreen />,
  },
];

/** The routes. Render inside `Providers` and a router. */
export function App() {
  return (
    <Routes>
      {/* Outside the app's shell: the public page has its own header. */}
      <Route index element={<HomeRedirect />} />
      <Route element={<Layout />}>
        <Route path="sign-in" element={<SignInPage />} />
        {screens.map((screen) => (
          <Route
            key={screen.path}
            path={screen.path}
            element={
              <RoleGuard path={screen.path} roles={screen.roles}>
                {built[screen.path] ?? <PlaceholderPage title={screen.label} />}
              </RoleGuard>
            }
          />
        ))}
        {residentScreens.map((screen) => (
          <Route
            key={screen.path}
            path={screen.path}
            element={
              <RoleGuard path={screen.path} roles={screen.roles}>
                {screen.page}
              </RoleGuard>
            }
          />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
