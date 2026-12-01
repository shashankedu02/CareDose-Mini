import { Link } from "react-router";
import { en } from "../../shared/i18n/en";

export function HomeLink() {
  return (
    <Link
      to="/"
      className="inline-flex min-h-12 items-center font-semibold text-accent underline focus-visible:outline-2 focus-visible:outline-accent"
    >
      {en.goHome}
    </Link>
  );
}
