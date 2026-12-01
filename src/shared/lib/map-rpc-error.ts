import { en } from "../i18n/en";

type ErrorCode = keyof typeof en.errors;

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && Object.hasOwn(en.errors, value);
}

/**
 * Turns a failed call into user text. A database function puts the error code in
 * `message` (API_DOCUMENTATION section 1). Only catalogue text is ever returned,
 * so `detail`, `hint` and unknown messages cannot reach the screen.
 */
export function mapRpcError(error: unknown): string {
  const code = (error as { message?: unknown } | null | undefined)?.message;
  return isErrorCode(code) ? en.errors[code] : en.genericError;
}
