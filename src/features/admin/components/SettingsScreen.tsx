import { en } from "../../../shared/i18n/en";
import { Page } from "../../../shared/ui/Page";
import { HomeSettings } from "./HomeSettings";
import { RoundTimes } from "./RoundTimes";

/** SC-10: round times and home settings, for the admin (FR-13, FR-31). */
export function SettingsScreen() {
  return (
    <Page title={en.screens.settings}>
      <RoundTimes />
      <HomeSettings />
    </Page>
  );
}
