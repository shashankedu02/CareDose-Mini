import { en } from "../../shared/i18n/en";
import { HomeLink } from "./HomeLink";
import { Page } from "../../shared/ui/Page";

export function NotFoundPage() {
  return (
    <Page title={en.notFound.title}>
      <p className="py-2">{en.notFound.body}</p>
      <HomeLink />
    </Page>
  );
}
