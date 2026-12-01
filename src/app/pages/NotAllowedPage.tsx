import { en } from "../../shared/i18n/en";
import { HomeLink } from "./HomeLink";
import { Page } from "../../shared/ui/Page";

export function NotAllowedPage() {
  return (
    <Page title={en.notAllowed.title}>
      <p className="py-2">{en.notAllowed.body}</p>
      <HomeLink />
    </Page>
  );
}
