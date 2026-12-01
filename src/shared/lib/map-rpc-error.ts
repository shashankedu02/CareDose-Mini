import { en } from "../i18n/en";

type ErrorCode = keyof typeof en.errors;

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && Object.hasOwn(en.errors, value);
}

/**
 * Turns a failed call into user text. A database function puts the error code in
 * `message` (API_DOCUMENTATION section 1). Supabase Auth puts its own code in
 * `code`; of those only a wrong email or password has its own text. Only
 * catalogue text is ever returned, so `detail`, `hint` and unknown messages
 * cannot reach the screen.
 */
export function mapRpcError(error: unknown): string {
  const failure = error as
    { message?: unknown; code?: unknown } | null | undefined;
  const message = failure?.message;
  if (isErrorCode(message)) return en.errors[message];
  return failure?.code === "invalid_credentials"
    ? en.signIn.invalidCredentials
    : en.genericError;
}
