import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import { createServer } from "node:http";
import { validateCodeRequest, validateAuthPayload, REQUEST_LIMITS } from "../services/requestPolicy.js";
import { createConcurrencyGate } from "../services/concurrencyGate.js";
import { createEndpointLimiter } from "../middleware/rateLimit.js";
import { apiErrorHandler, createCorsOptions, getAllowedOrigins, getTrustedProxyHops, securityHeaders } from "../middleware/httpSecurity.js";
import authRouter from "../routes/auth.js";
import reviewRouter from "../routes/review.js";

const listen = async (app, t) => {
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
};

test("central request policy validates types, aliases, supported review languages and limits", () => {
  assert.equal(validateCodeRequest({ code: "const x = 1;", language: "js" }, { requireKnownLanguage: true }).language, "javascript");
  assert.equal(validateCodeRequest({ code: "const x = 1;", language: "ruby" }, { requireKnownLanguage: true }).code, "UNSUPPORTED_LANGUAGE");
  assert.equal(validateCodeRequest({ code: ["bad"], language: "js" }).code, "INVALID_CODE");
  assert.equal(validateCodeRequest({ code: "x".repeat(REQUEST_LIMITS.maxCodeChars + 1), language: "js" }).status, 413);
  assert.equal(validateCodeRequest({ code: `${"x\n".repeat(REQUEST_LIMITS.maxCodeLines)}`, language: "js" }).code, "TOO_MANY_LINES");
  assert.equal(validateAuthPayload({ email: "not-an-email", password: "abcdef" }, "login").ok, false);
  assert.equal(validateAuthPayload({ email: "a@b.co", password: "abcdef" }, "login").ok, true);
});

test("malformed and oversized JSON return bounded consistent API errors", async (t) => {
  const app = express();
  app.use(express.json({ limit: "1kb" }));
  app.post("/", (_req, res) => res.json({ ok: true }));
  app.use(apiErrorHandler);
  const base = await listen(app, t);
  const malformed = await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: "{" });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).code, "INVALID_JSON");
  const large = await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: "x".repeat(2000) }) });
  assert.equal(large.status, 413);
  assert.equal((await large.json()).code, "PAYLOAD_TOO_LARGE");
});

test("review request rejects unknown languages and oversized source before invoking Groq", async (t) => {
  const app = express();
  app.use(express.json({ limit: REQUEST_LIMITS.jsonBodyBytes }));
  app.use("/api/review", reviewRouter);
  app.use(apiErrorHandler);
  const base = await listen(app, t);
  const unknown = await fetch(`${base}/api/review`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: "function hello() { return 1; }", language: "ruby" }),
  });
  assert.equal(unknown.status, 400);
  assert.equal((await unknown.json()).code, "UNSUPPORTED_LANGUAGE");
  const oversized = await fetch(`${base}/api/review`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: `const value = 1;\n${"x\n".repeat(REQUEST_LIMITS.maxCodeLines)}`, language: "javascript" }),
  });
  assert.equal(oversized.status, 413);
  assert.equal((await oversized.json()).code, "TOO_MANY_LINES");
});

test("endpoint rate limiter returns a controlled 429 response", async (t) => {
  const app = express();
  app.use(createEndpointLimiter({ windowMs: 60_000, max: 1, code: "TEST_LIMIT", error: "Slow down." }));
  app.get("/", (_req, res) => res.json({ ok: true }));
  const base = await listen(app, t);
  assert.equal((await fetch(base)).status, 200);
  const limited = await fetch(base);
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).code, "TEST_LIMIT");
});

test("concurrency gate bounds concurrent work and releases capacity after failure", async () => {
  const gate = createConcurrencyGate(1, "test");
  let release;
  const pending = gate.run(() => new Promise((resolve) => { release = resolve; }));
  await new Promise((resolve) => setImmediate(resolve));
  await assert.rejects(gate.run(async () => {}), { code: "SERVICE_OVERLOADED" });
  release("done");
  assert.equal(await pending, "done");
  assert.equal(gate.active, 0);
  await assert.rejects(gate.run(async () => { throw new Error("private"); }));
  assert.equal(gate.active, 0);
});

test("CORS allowlist is environment-aware and blocks disallowed origins", async (t) => {
  assert.deepEqual(getAllowedOrigins({ NODE_ENV: "production", CLIENT_URL: "https://debugify.example" }), ["https://debugify.example"]);
  assert.equal(getTrustedProxyHops({ TRUST_PROXY_HOPS: "2" }), 2);
  assert.throws(() => getTrustedProxyHops({ TRUST_PROXY_HOPS: "10" }));
  const app = express();
  app.disable("x-powered-by");
  app.use(securityHeaders);
  app.use(cors(createCorsOptions({ NODE_ENV: "production", CLIENT_URL: "https://debugify.example" })));
  app.get("/", (_req, res) => res.json({ ok: true }));
  app.use(apiErrorHandler);
  const base = await listen(app, t);
  const allowed = await fetch(base, { headers: { origin: "https://debugify.example" } });
  assert.equal(allowed.headers.get("access-control-allow-origin"), "https://debugify.example");
  assert.equal(allowed.headers.get("x-content-type-options"), "nosniff");
  assert.equal(allowed.headers.get("x-powered-by"), null);
  const denied = await fetch(base, { headers: { origin: "https://attacker.example" } });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).code, "CORS_ORIGIN_DENIED");
});

test("invalid JWT and internal errors do not expose secrets or provider details", async (t) => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-only-secret-with-at-least-32-characters";
  t.after(() => { if (previous === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previous; });
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRouter);
  app.get("/private-error", (_req, _res, next) => next(new Error("db-password=do-not-disclose")));
  app.use(apiErrorHandler);
  const base = await listen(app, t);
  const invalidJwt = await fetch(`${base}/api/auth/me`, { headers: { authorization: "Bearer abc.def.ghi" } });
  assert.equal(invalidJwt.status, 401);
  const jwtBody = await invalidJwt.json();
  assert.equal(jwtBody.code, "UNAUTHORIZED");
  assert.doesNotMatch(JSON.stringify(jwtBody), /secret|abc\.def/i);
  const expired = jwt.sign({ id: "507f1f77bcf86cd799439011" }, process.env.JWT_SECRET, { algorithm: "HS256", expiresIn: -1 });
  const expiredResponse = await fetch(`${base}/api/auth/me`, { headers: { authorization: `Bearer ${expired}` } });
  assert.equal(expiredResponse.status, 401);
  const originalConsoleError = console.error;
  const capturedLogs = [];
  console.error = (...args) => capturedLogs.push(args.join(" "));
  const internal = await fetch(`${base}/private-error`);
  console.error = originalConsoleError;
  assert.equal(internal.status, 500);
  assert.doesNotMatch(await internal.text(), /do-not-disclose/);
  assert.doesNotMatch(capturedLogs.join(" "), /do-not-disclose/);
});
