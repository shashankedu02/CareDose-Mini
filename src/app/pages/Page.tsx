import { useEffect, type ReactNode } from "react";
import { en } from "../../shared/i18n/en";

interface Props {
  title: string;
  children?: ReactNode;
}

export function Page({ title, children }: Props) {
  useEffect(() => {
    document.title = `${title} - ${en.appName}`;
  }, [title]);

  return (
    <>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </>
  );
}
