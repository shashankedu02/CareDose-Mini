import { en } from "../shared/i18n/en";
import { DemoBanner } from "./DemoBanner";

export function App() {
  return (
    <>
      <DemoBanner />
      <main className="p-4">
        <h1 className="text-2xl font-semibold">{en.appName}</h1>
      </main>
    </>
  );
}
