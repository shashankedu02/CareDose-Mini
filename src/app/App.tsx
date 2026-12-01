import { Route, Routes } from "react-router";
import { Layout } from "./Layout";
import { HomeRedirect } from "./HomeRedirect";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { SignInPage } from "./pages/SignInPage";
import { RoleGuard } from "./RoleGuard";
import { screens } from "./screens";

/** The routes. Render inside `Providers` and a router. */
export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomeRedirect />} />
        <Route path="sign-in" element={<SignInPage />} />
        {screens.map((screen) => (
          <Route
            key={screen.path}
            path={screen.path}
            element={
              <RoleGuard path={screen.path} roles={screen.roles}>
                <PlaceholderPage title={screen.label} />
              </RoleGuard>
            }
          />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
