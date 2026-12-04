import { vi } from "vitest";
import type { Role } from "../features/auth";
import { createSupabaseClient } from "../shared/supabase/client";
import type { SettingsRow } from "../features/admin/hooks/useSettings";
import { demoSettings, writeFakeAdmin } from "./fake-admin";
import type { StaffRow } from "../features/admin/hooks/useStaff";
import { addFakeStaff, demoStaff, setFakeStaffActive } from "./fake-staff";
import {
  changeFakeRecord,
  recordFakeDose,
  type RecordStore,
} from "./fake-doses";
import {
  confirmFakePrescription,
  createFakePrescription,
  demoSlots,
  holdFakePrescriptions,
  selectPrescriptions,
  stopFakePrescription,
  type KeyStore,
  type PrescriptionRow,
  type SlotRow,
} from "./fake-prescriptions";
import type { ChainRow } from "../features/doses/chain";
import type { BoardRow } from "../features/doses/dose";
import {
  demoResidents,
  selectResidents,
  writeResident,
  type ResidentRow,
} from "./fake-residents";

// A pretend Supabase project at the network level: the real client library runs
// against it. Nothing here is a real address, key, token or person.

export const FAKE_URL = "https://caredose-test.invalid";
export const FAKE_USER_ID = "00000000-0000-4000-a000-0000000000c1";
export const FAKE_EMAIL = "demo-staff@example.test";

export interface FakeBackendOptions {
  /** Start with a stored session, as after an earlier sign-in. */
  signedIn?: boolean;
  /** `null`: row level security returns no profile row. */
  role?: Role | null;
  /** What the profile request does instead of answering with the role. */
  profile?: "no-answer" | "server-error" | "cut-off";
  /** The profile request is refused with this HTTP status. */
  profileStatus?: number;
  /** What the profile row says about `active`. */
  profileActive?: boolean;
  /** The profile reply is decided at once but not sent until this settles. */
  holdProfile?: Promise<void>;
  /** The code Supabase Auth refuses the sign-in with. */
  signInError?: string;
  /** The server clock minus the phone clock, in milliseconds. */
  clockOffsetMs?: number;
  /** The sign-out request never reaches the server. */
  signOutUnreachable?: boolean;
  residents?: ResidentRow[];
  prescriptions?: PrescriptionRow[];
  roundSlots?: SlotRow[];
  settings?: SettingsRow;
  /** Every staff member, as an admin reads them. */
  staff?: StaffRow[];
  /** The signed-in person is still on a temporary password. */
  mustChangePassword?: boolean;
  /** `admin-create-staff` refuses with this code. */
  createStaffError?: string;
  /** Auth refuses the new password with this code. */
  passwordError?: string;
  /** The rows of `v_dose_board`. */
  doses?: BoardRow[];
  /** The rows of `v_dose_record_chain`. */
  chain?: ChainRow[];
  /** Reading the chain is refused with a server error. */
  chainDown?: boolean;
  /** Reading the board is refused with a server error. */
  dosesDown?: boolean;
  /** The server says it holds more rows than it sent (a cut-short list). */
  dosesTotal?: number;
  /** `record_dose` refuses with this error code. */
  recordError?: string;
  /** Reading prescriptions is refused with a server error. */
  prescriptionsDown?: boolean;
  /** A prescription function does its work, then the reply is lost. */
  replyLost?: boolean;
  /** Reading residents is refused with a server error. */
  residentsDown?: boolean;
  /** The write functions refuse with this error code. */
  writeError?: string;
  /** The `details` sent with that code, for instance the field it names. */
  writeErrorDetail?: string;
  /** The write functions get no answer. */
  writeUnreachable?: boolean;
  /** The write functions are not answered until this settles. */
  holdWrite?: Promise<void>;
  /** Sign-in is not answered until this settles. */
  holdSignIn?: Promise<void>;
}

export interface FakeRequest {
  method: string;
  path: string;
  search: string;
  body: string;
}

const user = {
  id: FAKE_USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: FAKE_EMAIL,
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

function reply(status: number, body: unknown): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** The server starts to answer and the connection drops before the end. */
function cutOff(): Response {
  const body = new ReadableStream({
    start: (stream) => stream.error(new TypeError("connection lost")),
  });
  return new Response(body, {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

let nextClient = 0;

export function fakeBackend(options: FakeBackendOptions = {}) {
  // Each test changes this object to change the server's answers.
  const server: FakeBackendOptions & {
    residents: ResidentRow[];
    prescriptions: PrescriptionRow[];
    roundSlots: SlotRow[];
    settings: SettingsRow;
    staff: StaffRow[];
    doses: BoardRow[];
    chain: ChainRow[];
  } = {
    role: "caregiver",
    residents: demoResidents(),
    prescriptions: [],
    roundSlots: demoSlots(),
    settings: demoSettings(),
    staff: demoStaff(FAKE_USER_ID),
    doses: [],
    chain: [],
    ...options,
  };
  const keys: KeyStore = new Map();
  const recordKeys: RecordStore = new Map();
  const requests: FakeRequest[] = [];

  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const sent = await request.text();
    requests.push({
      method: request.method,
      path: url.pathname,
      search: url.search,
      body: sent,
    });

    switch (url.pathname) {
      case "/auth/v1/token":
        await server.holdSignIn;
        return server.signInError
          ? reply(400, {
              code: server.signInError,
              error_code: server.signInError,
              msg: "internal auth text",
            })
          : reply(200, session());
      case "/auth/v1/logout":
        if (server.signOutUnreachable) throw new TypeError("offline");
        return reply(204, null);
      case "/rest/v1/staff_profiles": {
        // Without an id it is the admin's list, not the own profile.
        if (!url.searchParams.has("id")) return reply(200, server.staff);
        if (server.profile === "no-answer") throw new TypeError("offline");
        if (server.profile === "cut-off") return cutOff();
        if (server.profile === "server-error") {
          return reply(500, { message: "internal database text" });
        }
        if (server.profileStatus) {
          return reply(server.profileStatus, { message: "refused" });
        }
        const rows = server.role
          ? [
              {
                role: server.role,
                active: server.profileActive ?? true,
                must_change_password: server.mustChangePassword ?? false,
              },
            ]
          : [];
        await server.holdProfile;
        return reply(200, rows);
      }
      case "/rest/v1/rpc/get_server_time":
        return reply(200, {
          now: new Date(Date.now() + (server.clockOffsetMs ?? 0)).toISOString(),
          timezone: "Asia/Kolkata",
        });
      case "/rest/v1/residents":
        return server.residentsDown
          ? reply(500, { message: "internal database text" })
          : reply(200, selectResidents(server.residents, url.searchParams));
      case "/rest/v1/round_slots":
        return reply(200, server.roundSlots);
      case "/functions/v1/admin-create-staff": {
        if (server.writeUnreachable) throw new TypeError("offline");
        return server.createStaffError
          ? reply(409, { ok: false, code: server.createStaffError })
          : reply(
              200,
              addFakeStaff(
                server.staff,
                JSON.parse(sent) as Record<string, unknown>,
              ),
            );
      }
      case "/rest/v1/rpc/set_staff_active": {
        if (server.writeError) {
          return reply(400, { code: "P0001", message: server.writeError });
        }
        setFakeStaffActive(
          server.staff,
          JSON.parse(sent) as Record<string, unknown>,
        );
        return reply(200, { ok: true });
      }
      case "/auth/v1/user": {
        if (request.method !== "PUT") return reply(200, session().user);
        return server.passwordError
          ? reply(422, {
              code: server.passwordError,
              error_code: server.passwordError,
              msg: "internal auth text",
            })
          : reply(200, session().user);
      }
      case "/rest/v1/rpc/complete_password_change": {
        if (server.writeError) {
          return reply(400, { code: "P0001", message: server.writeError });
        }
        server.mustChangePassword = false;
        return reply(200, { ok: true });
      }
      case "/rest/v1/app_settings":
        return reply(200, [server.settings]);
      case "/rest/v1/rpc/create_round_slot":
      case "/rest/v1/rpc/update_round_slot":
      case "/rest/v1/rpc/update_settings": {
        if (server.writeUnreachable) throw new TypeError("offline");
        if (server.writeError) {
          return reply(400, {
            code: "P0001",
            message: server.writeError,
            details: server.writeErrorDetail ?? "internal detail text",
          });
        }
        writeFakeAdmin(
          url.pathname.split("/").pop()!,
          server.settings,
          server.roundSlots,
          JSON.parse(sent) as Record<string, unknown>,
        );
        return reply(200, { ok: true });
      }
      case "/rest/v1/prescriptions":
        return server.prescriptionsDown
          ? reply(500, { message: "internal database text" })
          : reply(
              200,
              selectPrescriptions(
                server.prescriptions,
                url.searchParams,
                server.residents,
              ),
            );
      case "/rest/v1/v_dose_board": {
        if (server.dosesDown) {
          return reply(500, { message: "internal database text" });
        }
        const id = url.searchParams.get("dose_event_id")?.replace(/^eq\./, "");
        const rows = server.doses.filter(
          (row) => !id || row.dose_event_id === id,
        );
        return new Response(JSON.stringify(rows), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "content-range": `0-${Math.max(rows.length - 1, 0)}/${server.dosesTotal ?? rows.length}`,
          },
        });
      }
      case "/rest/v1/v_dose_record_chain":
        return server.chainDown
          ? reply(500, { message: "internal database text" })
          : reply(200, server.chain);
      case "/rest/v1/rpc/correct_dose_record":
      case "/rest/v1/rpc/void_dose_record": {
        await server.holdWrite;
        if (server.writeUnreachable) throw new TypeError("offline");
        const result = server.recordError
          ? { code: server.recordError }
          : changeFakeRecord(
              server.doses,
              server.chain,
              recordKeys,
              JSON.parse(sent) as Record<string, unknown>,
              "DEMO Supervisor",
            );
        if ("code" in result) {
          return reply(400, {
            code: "P0001",
            message: result.code,
            details: "internal detail text",
            hint: "{}",
          });
        }
        if (server.replyLost) throw new TypeError("connection lost");
        return reply(200, result);
      }
      case "/rest/v1/rpc/record_dose": {
        await server.holdWrite;
        if (server.writeUnreachable) throw new TypeError("offline");
        const code = server.recordError;
        if (code) {
          return reply(400, {
            code: "P0001",
            message: code,
            details: "internal detail text",
            hint: "{}",
          });
        }
        const result = recordFakeDose(
          server.doses,
          recordKeys,
          JSON.parse(sent) as Record<string, unknown>,
          "DEMO Staff",
        );
        if ("code" in result) {
          return reply(400, {
            code: "P0001",
            message: result.code,
            details: "internal detail text",
            hint: "{}",
          });
        }
        if (server.replyLost) throw new TypeError("connection lost");
        return reply(200, { ...result, state: "recorded" });
      }
      case "/rest/v1/rpc/create_prescription":
      case "/rest/v1/rpc/stop_prescription":
      case "/rest/v1/rpc/confirm_prescription": {
        await server.holdWrite;
        if (server.writeUnreachable) throw new TypeError("offline");
        if (server.writeError) {
          return reply(400, {
            code: "P0001",
            message: server.writeError,
            details: server.writeErrorDetail ?? "internal detail text",
          });
        }
        const args = JSON.parse(sent) as Record<string, unknown>;
        const id = url.pathname.endsWith("create_prescription")
          ? createFakePrescription(server.prescriptions, keys, args)
          : url.pathname.endsWith("stop_prescription")
            ? stopFakePrescription(server.prescriptions, args)
            : confirmFakePrescription(server.prescriptions, args);
        if (server.replyLost) throw new TypeError("connection lost");
        return reply(200, { ok: true, prescription_id: id });
      }
      case "/rest/v1/rpc/create_resident":
      case "/rest/v1/rpc/update_resident": {
        await server.holdWrite;
        if (server.writeUnreachable) throw new TypeError("offline");
        if (server.writeError) {
          return reply(400, {
            code: "P0001",
            message: server.writeError,
            details: "internal detail text",
          });
        }
        const args = JSON.parse(sent) as Record<string, unknown>;
        if (args.p_active === false) {
          holdFakePrescriptions(server.prescriptions, args.p_resident_id);
        }
        const id = writeResident(server.residents, args);
        return reply(200, { ok: true, resident_id: id });
      }
      default:
        return reply(404, { message: "not part of the fake backend" });
    }
  });

  // A name of its own, so clients from different tests never hear each other.
  const storageKey = `caredose.test.${(nextClient += 1)}`;
  const stored = new Map<string, string>();
  if (server.signedIn) stored.set(storageKey, JSON.stringify(session()));

  const client = createSupabaseClient(FAKE_URL, "not-a-real-key", {
    fetch,
    auth: {
      storageKey,
      autoRefreshToken: false,
      storage: {
        getItem: (key) => stored.get(key) ?? null,
        setItem: (key, value) => void stored.set(key, value),
        removeItem: (key) => void stored.delete(key),
      },
    },
  });

  return {
    client,
    server,
    requests,
    /** The requests made to one address. */
    calls: (path: string) => requests.filter((item) => item.path === path),
    hasStoredSession: () => stored.has(storageKey),
  };
}
