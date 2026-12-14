import assert from "node:assert/strict";
import Module, { createRequire } from "node:module";
import { test } from "node:test";
import { NextRequest } from "next/server";

// Next supplies an empty server-only marker in server builds. Stub it in this test process.
const require = createRequire(import.meta.url);
const marker = require.resolve("server-only");
require.cache[marker] = new Module(marker);
const { POST } = require("../src/app/api/auth/otp/route") as typeof import("../src/app/api/auth/otp/route");

const origin = "https://app.test";
const url = "https://relay.test/api/send";
const secret = "x".repeat(32);
const email = "test@example.test";
function send() {
  return POST(new NextRequest(origin + "/api/auth/otp", {
    method: "POST", headers: { origin }, body: JSON.stringify({ operation: "send", email }),
  }));
}

test("OTP relay", async t => {
  const original = process.env;
  process.env = { ...original, APP_ORIGIN: origin, DATABASE_URL: "mock" };
  const state = globalThis as typeof globalThis & { db?: unknown };
  const previous = state.db;
  t.after(() => { process.env = original; state.db = previous; });

  const deleted: unknown[] = [];
  let id = "";
  state.db = {
    user: { findFirst: async () => ({ email }) },
    $queryRaw: async () => [{ count: 1 }],
    emailOtp: {
      create: async ({ data }: { data: { id: string } }) => { id = data.id; },
      deleteMany: async (args: unknown) => { deleted.push(args); },
    },
  };
  const logs = t.mock.method(console, "error", () => {});
  const http = t.mock.method(globalThis, "fetch", async () => Response.json({ ok: true }));
  for (const [endpoint, key] of [["", ""], ["", secret], ["bad", secret], ["http://relay.test", secret],
    ["https://user@relay.test", secret], [url, ""], [url, " ".repeat(32)], [url, secret.slice(1)]]) {
    process.env.EMAIL_RELAY_URL = endpoint;
    process.env.EMAIL_RELAY_SECRET = key;
    const response = await send();
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "Email sign-in is not configured yet. Use your password or contact the organizer." });
  }
  assert.equal(http.mock.callCount(), 0);
  assert.equal(deleted.length, 0);

  process.env.EMAIL_RELAY_SECRET = secret;
  const success = await send();
  assert.equal(success.status, 200);
  assert.deepEqual(await success.json(), { challenge: id });
  assert.equal(deleted.length, 1);
  assert.equal(http.mock.callCount(), 1);
  const [target, options] = http.mock.calls[0].arguments;
  assert.equal(String(target), url);
  assert.equal(options?.method, "POST");
  assert.equal(options?.redirect, "error");
  assert.deepEqual(options?.headers, { Authorization: "Bearer " + secret, "Content-Type": "application/json" });
  const message = JSON.parse(String(options?.body));
  assert.deepEqual(Object.keys(message).sort(), ["subject", "text", "to"]);
  assert.equal(message.to, email);
  assert.equal(message.subject, "Your Spy Chase sign-in code");
  assert.match(message.text, /^Your sign-in code is \d{6}\.\n\nIt expires in 10 minutes and can be used once\. Do not share this code\. If you did not request it, ignore this email\.$/);
  assert.equal(logs.mock.callCount(), 0);

  for (const [status, diagnostic, malformed] of [
    [401, "RELAY_AUTH"], [422, "RELAY_HTTP"], [502, "RELAY_HTTP"],
    [200, "RELAY_INVALID_RESPONSE", true], [200, "RELAY_INVALID_RESPONSE"],
    [undefined, "RELAY_NETWORK"], [undefined, "RELAY_TIMEOUT"],
  ] as const) {
    const count = http.mock.callCount();
    if (diagnostic === "RELAY_TIMEOUT") {
      t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort());
    }
    http.mock.mockImplementationOnce(async () => {
      if (!status) throw Object.assign(new Error(message.text), { code: "PRIVATE" });
      if (malformed) return new Response("private malformed response");
      return Response.json({ ok: status !== 200, raw: "private" }, { status });
    });
    deleted.length = 0;
    id = "";
    const failure = await send();
    assert.equal(failure.status, 503);
    assert.deepEqual(await failure.json(), { error: "Unable to send the email code right now. Please try again later or use your password." });
    assert.equal(http.mock.callCount(), count + 1);
    assert.ok(id);
    assert.equal(deleted.length, 2);
    assert.deepEqual(deleted[1], { where: { id } });
    assert.equal(logs.mock.callCount(), count);
    assert.deepEqual(logs.mock.calls[count - 1].arguments, ["Email OTP failure",
      { stage: "relay-send", code: diagnostic, responseCode: status, command: undefined }]);
  }
});
