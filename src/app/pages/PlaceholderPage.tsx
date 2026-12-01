import { Page } from "../../shared/ui/Page";

// A heading only. Each screen replaces this in its own task.
export function PlaceholderPage({ title }: { title: string }) {
  return <Page title={title} />;
}
