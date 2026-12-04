import { useEffect, type ReactNode } from "react";
import { en } from "../i18n/en";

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
      {/* A heading can be a resident's name, which may have no spaces. */}
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight wrap-anywhere">
        {title}
      </h1>
      {children}
    </>
  );
}
