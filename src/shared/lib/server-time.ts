/** The result of `get_server_time` (API_DOCUMENTATION section 2). */
export interface ServerTime {
  now: string;
  timezone: string;
}

/** `null` means the server time is not available. */
export type GetServerTime = () => Promise<ServerTime | null>;

// Used when there is no backend. Otherwise `Providers` passes in the real call.
export const unavailableServerTime: GetServerTime = () => Promise.resolve(null);
