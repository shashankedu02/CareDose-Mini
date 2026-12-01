import { useState, type ReactNode } from "react";
import { AuthContext } from "../auth-context";
import { readStubRole, stubAuthState, type StubRole } from "../stub-auth";

interface Props {
  role?: StubRole;
  children: ReactNode;
}

export function StubAuthProvider({ role, children }: Props) {
  const [value] = useState(() => ({
    auth: stubAuthState(role ?? readStubRole()),
  }));

  return <AuthContext value={value}>{children}</AuthContext>;
}
