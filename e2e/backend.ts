import type { BrowserContext, Route } from "@playwright/test";
import {
  confirmFakePrescription,
  createFakePrescription,
  demoSlots,
  holdFakePrescriptions,
  selectPrescriptions,
  stopFakePrescription,
  type KeyStore,
  type PrescriptionRow,
} from "../src/test/fake-prescriptions";
import {
  demoResidents,
  selectResidents,
  writeResident,
  type ResidentRow,
} from "../src/test/fake-residents";

// A pretend Supabase project for the browser tests. The address ends in
// `.invalid`, which can never resolve, so a request that is not mocked fails
// instead of reaching a real project. Nothing here is a real key or person.

export const BACKEND_URL = "https://caredose-e2e.invalid";
export const EMAIL = "demo-staff@example.test";
export const USER_ID = "00000000-0000-4000-a000-0000000000c1";

export type Role = "caregiver" | "supervisor" | "admin";

export interface Backend {
  /** `null`: row level security returns no profile row. */
  role: Role | null;
  rejectSignIn: boolean;
  /** The server clock minus the phone clock, in milliseconds. */
  clockOffsetMs: number;
  /** Set together with `context.setOffline`: routes answer even offline. */
  offline: boolean;
  residents: ResidentRow[];
  prescriptions: PrescriptionRow[];
  /** Ids already made, by idempotency key. */
  keys: KeyStore;
  /** Paths asked for, in order. */
  paths: string[];
}

const user = {
  id: USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: EMAIL,
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-12-01T00:00:00Z",
};

function session() {
  return {
    access_token: "not-a-real-token",
    refresh_token: "not-a-real-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user,
  };
}

async function answer(route: Route, backend: Backend) {
  if (backend.offline) return route.abort("internetdisconnected");

  const request = route.request();
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    // A "*" here would not cover the Authorization header.
    "access-control-allow-headers":
      request.headers()["access-control-request-headers"] ?? "",
  };
  if (request.method() === "OPTIONS") {
    return route.fulfill({ status: 204, headers });
  }

  const { pathname } = new URL(request.url());
  backend.paths.push(pathname);
  const reply = (status: number, json: unknown) =>
    route.fulfill({ status, headers, json });

  switch (pathname) {
    case "/auth/v1/token":
      return backend.rejectSignIn
        ? reply(400, {
            code: "invalid_credentials",
            error_code: "invalid_credentials",
            msg: "internal auth text",
          })
        : reply(200, session());
    case "/auth/v1/logout":
      return route.fulfill({ status: 204, headers });
    case "/rest/v1/staff_profiles":
      return reply(
        200,
        backend.role ? [{ role: backend.role, active: true }] : [],
      );
    case "/rest/v1/rpc/get_server_time":
      return reply(200, {
        now: new Date(Date.now() + backend.clockOffsetMs).toISOString(),
        timezone: "Asia/Kolkata",
      });
    case "/rest/v1/residents":
      return reply(
        200,
        selectResidents(backend.residents, new URL(request.url()).searchParams),
      );
    case "/rest/v1/round_slots":
      return reply(200, demoSlots());
    case "/rest/v1/prescriptions":
      return reply(
        200,
        selectPrescriptions(
          backend.prescriptions,
          new URL(request.url()).searchParams,
        ),
      );
    case "/rest/v1/rpc/create_prescription":
      return reply(200, {
        ok: true,
        prescription_id: createFakePrescription(
          backend.prescriptions,
          backend.keys,
          request.postDataJSON() as Record<string, unknown>,
        ),
      });
    case "/rest/v1/rpc/stop_prescription":
      return reply(200, {
        ok: true,
        prescription_id: stopFakePrescription(
          backend.prescriptions,
          request.postDataJSON() as Record<string, unknown>,
        ),
      });
    case "/rest/v1/rpc/confirm_prescription":
      return reply(200, {
        ok: true,
        prescription_id: confirmFakePrescription(
          backend.prescriptions,
          request.postDataJSON() as Record<string, unknown>,
        ),
      });
    case "/rest/v1/rpc/create_resident":
    case "/rest/v1/rpc/update_resident": {
      const args = request.postDataJSON() as Record<string, unknown>;
      if (args.p_active === false) {
        holdFakePrescriptions(backend.prescriptions, args.p_resident_id);
      }
      return reply(200, {
        ok: true,
        resident_id: writeResident(backend.residents, args),
      });
    }
    default:
      return reply(404, { message: "not part of the fake backend" });
  }
}

export async function mockBackend(
  context: BrowserContext,
  options: Partial<Backend> = {},
): Promise<Backend> {
  const backend: Backend = {
    role: "caregiver",
    rejectSignIn: false,
    clockOffsetMs: 0,
    offline: false,
    paths: [],
    residents: demoResidents(),
    prescriptions: [],
    keys: new Map(),
    ...options,
  };
  await context.route(`${BACKEND_URL}/**`, (route) => answer(route, backend));
  return backend;
}

/** Starts each page load with a stored session, as after an earlier sign-in. */
export async function storeSession(context: BrowserContext) {
  await context.addInitScript(
    (value) => window.localStorage.setItem("caredose.auth", value),
    JSON.stringify(session()),
  );
}

/** A signed-in person with this role; `null` has no visible profile. */
export async function signedInAs(
  context: BrowserContext,
  role: Role | null,
  options: Partial<Omit<Backend, "role">> = {},
) {
  await storeSession(context);
  return mockBackend(context, { ...options, role });
}
