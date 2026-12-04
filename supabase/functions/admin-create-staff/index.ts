// Edge Function admin-create-staff (API_DOCUMENTATION 5.1). Thin: it reads the
// request, gives the steps in handler.ts the two clients, and answers. The
// service role key comes from the platform's environment and never leaves it.
// It is verified by the platform too (verify JWT). Nothing is logged.

import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { createStaff, type Gateway } from "./handler.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers });

function required(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") {
    return answer(405, { ok: false, code: "VALIDATION_FAILED" });
  }

  try {
    const url = required("SUPABASE_URL");
    const options = { auth: { persistSession: false } };
    const token = (request.headers.get("Authorization") ?? "").replace(
      /^Bearer /i,
      "",
    );
    // The caller's own login, for the check of who is asking (D-037).
    const asCaller = createClient(url, required("SUPABASE_ANON_KEY"), {
      ...options,
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const asService = createClient(
      url,
      required("SUPABASE_SERVICE_ROLE_KEY"),
      options,
    );

    const gateway: Gateway = {
      async callerId() {
        if (!token) return null;
        const { data, error } = await asCaller.auth.getUser(token);
        return error ? null : (data.user?.id ?? null);
      },
      async callerProfile(id) {
        const { data, error } = await asCaller
          .from("staff_profiles")
          .select("role, active")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        return data;
      },
      async createUser(email, password) {
        const { data, error } = await asService.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        });
        if (error) {
          return {
            error: error.code === "email_exists" ? "email_exists" : "failed",
          };
        }
        return { id: data.user.id };
      },
      async createProfile(userId, fullName, role, actorId) {
        const { error } = await asService.rpc("create_staff_profile", {
          p_user_id: userId,
          p_full_name: fullName,
          p_role: role,
          p_actor: actorId,
        });
        return { ok: !error };
      },
      async deleteUser(id) {
        const { error } = await asService.auth.admin.deleteUser(id);
        return { ok: !error };
      },
    };

    const body: unknown = await request.json().catch(() => null);
    const reply = await createStaff(gateway, body);
    return answer(reply.status, reply.body);
  } catch {
    return answer(500, { ok: false, code: "STAFF_CREATE_FAILED" });
  }
});
