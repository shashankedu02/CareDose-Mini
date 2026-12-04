import type { BrowserContext, Route } from "@playwright/test";
import type { BoardRow } from "../src/features/doses/dose";
import { demoSettings, writeFakeAdmin } from "../src/test/fake-admin";
import {
  addFakeStaff,
  demoStaff,
  setFakeStaffActive,
} from "../src/test/fake-staff";
import type { ChainRow } from "../src/features/doses/chain";
import {
  changeFakeRecord,
  recordFakeDose,
  type RecordStore,
} from "../src/test/fake-doses";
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
  /** The rows of `v_dose_board`. */
  doses: BoardRow[];
  /** The rows of `v_dose_record_chain`. */
  chain: ChainRow[];
  slots: ReturnType<typeof demoSlots>;
  settings: ReturnType<typeof demoSettings>;
  staff: ReturnType<typeof demoStaff>;
  /** Ids already made, by idempotency key. */
  keys: KeyStore;
  recordKeys: RecordStore;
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
      // Without an id it is the admin's list, not the own profile.
      if (!new URL(request.url()).searchParams.has("id")) {
        return reply(200, backend.staff);
      }
      return reply(
        200,
        backend.role ? [{ role: backend.role, active: true }] : [],
      );
    case "/functions/v1/admin-create-staff":
      return reply(
        200,
        addFakeStaff(
          backend.staff,
          request.postDataJSON() as Record<string, unknown>,
        ),
      );
    case "/rest/v1/rpc/set_staff_active":
      setFakeStaffActive(
        backend.staff,
        request.postDataJSON() as Record<string, unknown>,
      );
      return reply(200, { ok: true });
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
      return reply(200, backend.slots);
    case "/rest/v1/prescriptions":
      return reply(
        200,
        selectPrescriptions(
          backend.prescriptions,
          new URL(request.url()).searchParams,
          backend.residents,
        ),
      );
    case "/rest/v1/v_dose_board": {
      const id = new URL(request.url()).searchParams
        .get("dose_event_id")
        ?.replace(/^eq\./, "");
      const rows = backend.doses.filter(
        (row) => !id || row.dose_event_id === id,
      );
      return route.fulfill({
        status: 200,
        headers: {
          ...headers,
          "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}`,
        },
        json: rows,
      });
    }
    case "/rest/v1/app_settings":
      return reply(200, [backend.settings]);
    case "/rest/v1/rpc/create_round_slot":
    case "/rest/v1/rpc/update_round_slot":
    case "/rest/v1/rpc/update_settings":
      writeFakeAdmin(
        new URL(request.url()).pathname.split("/").pop()!,
        backend.settings,
        backend.slots,
        request.postDataJSON() as Record<string, unknown>,
      );
      return reply(200, { ok: true });
    case "/rest/v1/v_dose_record_chain":
      return reply(200, backend.chain);
    case "/rest/v1/rpc/correct_dose_record":
    case "/rest/v1/rpc/void_dose_record": {
      const result = changeFakeRecord(
        backend.doses,
        backend.chain,
        backend.recordKeys,
        request.postDataJSON() as Record<string, unknown>,
        "DEMO Supervisor",
      );
      return "code" in result
        ? reply(400, { code: "P0001", message: result.code })
        : reply(200, result);
    }
    case "/rest/v1/rpc/record_dose": {
      const result = recordFakeDose(
        backend.doses,
        backend.recordKeys,
        request.postDataJSON() as Record<string, unknown>,
        "DEMO Staff",
      );
      return "code" in result
        ? reply(400, {
            code: "P0001",
            message: result.code,
            details: "internal detail text",
            hint: "{}",
          })
        : reply(200, { ...result, state: "recorded" });
    }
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
    doses: [],
    chain: [],
    slots: demoSlots(),
    settings: demoSettings(),
    staff: demoStaff(USER_ID),
    keys: new Map(),
    recordKeys: new Map(),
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
