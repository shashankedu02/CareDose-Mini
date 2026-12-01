/** The result of `get_server_time` (API_DOCUMENTATION section 2). */
export interface ServerTime {
  now: string;
  timezone: string;
}

/** `null` means the server time is not available. */
export type GetServerTime = () => Promise<ServerTime | null>;

// There is no backend yet. T-011 passes in the real `get_server_time` call.
export const unavailableServerTime: GetServerTime = () => Promise.resolve(null);
