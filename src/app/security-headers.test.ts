import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const headers = readFileSync("public/_headers", "utf8");
const config = readFileSync("supabase/config.toml", "utf8");

test("Cloudflare Pages sends a strict CSP and the other browser-hardening headers", () => {
  const csp = headers.match(/Content-Security-Policy: (.+)/)?.[1] ?? "";
  expect(csp).toMatch(/default-src 'self'/);
  expect(csp).toMatch(/script-src 'self'(;|$)/);
  expect(csp).toMatch(/object-src 'none'/);
  expect(csp).toMatch(/frame-ancestors 'none'/);
  expect(csp).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline/);
  // The only outside origin the page may talk to is Supabase.
  const connect = csp.match(/connect-src ([^;]+)/)?.[1] ?? "";
  expect(connect.split(" ").filter((s) => s.startsWith("http"))).toEqual(["https://*.supabase.co"]);
  for (const name of ["X-Content-Type-Options: nosniff", "Referrer-Policy:", "Permissions-Policy:", "Strict-Transport-Security:"]) {
    expect(headers).toContain(name);
  }
});

test("the service worker is never cached for long, so a fix reaches everyone", () => {
  expect(headers).toMatch(/\/sw\.js\n\s+Cache-Control: no-cache/);
});

test("local Auth enforces a 10 character password with letters and digits", () => {
  expect(config).toMatch(/^minimum_password_length = 10$/m);
  expect(config).toMatch(/^password_requirements = "letters_digits"$/m);
});
