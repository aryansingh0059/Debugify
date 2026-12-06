import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getServerConfig, SERVER_ENVIRONMENT_VARIABLES, validateServerConfig } from "../config/env.js";
import { getGroqRetryConfig } from "../services/groqService.js";

const validEnv = (overrides = {}) => ({
  NODE_ENV: "test",
  PORT: "5000",
  GROQ_API_KEY: "gsk_test_key_value_that_is_not_a_placeholder",
  MONGODB_URI: "mongodb://localhost:27017/debugify",
  JWT_SECRET: "local-test-secret-that-has-enough-unique-characters-123",
  CLIENT_URL: "http://localhost:5173",
  GROQ_MODELS: "openai/gpt-oss-120b,openai/gpt-oss-20b",
  ...overrides,
});

test("central config supplies defaults and validates an explicit complete environment", () => {
  const config = validateServerConfig(validEnv());
  assert.equal(config.port, 5000);
  assert.equal(config.mongoUri, "mongodb://localhost:27017/debugify");
  assert.equal(config.groq.retry.requestTimeoutMs, 25_000);
  assert.equal(config.rates.review.max, 20);
  assert.equal(config.concurrency.reviews, 3);
  assert.equal(config.syntax.timeoutMs, 5_000);
  assert.equal(getServerConfig({}).request.jsonBodyBytes, 1_000_000);
});

test("startup validation fails with actionable errors for missing and invalid required settings", () => {
  assert.throws(() => validateServerConfig({}), (error) => {
    assert.match(error.message, /GROQ_API_KEY is required/);
    assert.match(error.message, /MONGODB_URI.*is required/);
    assert.match(error.message, /JWT_SECRET is required/);
    return true;
  });
  assert.throws(() => validateServerConfig(validEnv({ JWT_SECRET: "weak", MONGODB_URI: "https://db.example" })), /JWT_SECRET must be at least 32/);
  assert.throws(() => validateServerConfig(validEnv({ MONGODB_URI: "mongodb+srv://username:password@cluster.example.mongodb.net/debugify" })), /sample connection-string placeholder/);
  assert.throws(() => validateServerConfig(validEnv({ GROQ_API_KEY: "your_groq_api_key_here" })), /GROQ_API_KEY is required/);
  assert.throws(() => validateServerConfig(validEnv({ TRUST_PROXY_HOPS: "many" })), /TRUST_PROXY_HOPS must be an integer/);
  assert.throws(() => validateServerConfig(validEnv({ GROQ_REQUEST_TIMEOUT_MS: "fast" })), /GROQ_REQUEST_TIMEOUT_MS must be an integer/);
  assert.throws(() => validateServerConfig(validEnv({ NODE_ENV: "production", CLIENT_URL: "" })), /CLIENT_URL is required in production/);
});

test("legacy MONGO_URI is supported unless it conflicts with MONGODB_URI", () => {
  const legacy = validEnv({ MONGODB_URI: undefined, MONGO_URI: "mongodb://localhost:27017/legacy" });
  assert.equal(validateServerConfig(legacy).mongoUri, legacy.MONGO_URI);
  assert.throws(() => validateServerConfig(validEnv({ MONGO_URI: "mongodb://different/instance" })), /conflicts with the legacy MONGO_URI alias/);
});

test("server environment example documents every consumed backend variable without actual secrets", async () => {
  const example = await readFile(new URL("../.env.example", import.meta.url), "utf8");
  const documented = new Set([...example.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1]));
  for (const key of SERVER_ENVIRONMENT_VARIABLES) {
    if (key === "MONGO_URI") continue; // Legacy alias is documented in a comment; canonical key is MONGODB_URI.
    assert.ok(documented.has(key), `missing ${key} from server/.env.example`);
  }
  assert.match(example, /Legacy compatibility: MONGO_URI is accepted/);
  assert.doesNotMatch(example, /gsk_[A-Za-z0-9]{20,}/);
  assert.match(example, /MONGODB_URI=mongodb\+srv:\/\/username:password@cluster\.example/);
  assert.match(example, /JWT_SECRET=your_jwt_secret/);
});

test("Groq retry compatibility wrapper delegates to the centralized configuration", () => {
  assert.deepEqual(getGroqRetryConfig({ GROQ_MAX_TOTAL_ATTEMPTS: "999" }).maxTotalAttempts, 15);
});

test("client API configuration and client environment example use one build-time base URL", async () => {
  const [apiSource, authSource, example, landingSource] = await Promise.all([
    readFile(new URL("../../client/src/api/axios.js", import.meta.url), "utf8"),
    readFile(new URL("../../client/src/pages/AuthPage.jsx", import.meta.url), "utf8"),
    readFile(new URL("../../client/.env.example", import.meta.url), "utf8"),
    readFile(new URL("../../client/src/pages/LandingPage.jsx", import.meta.url), "utf8"),
  ]);
  assert.match(apiSource, /VITE_API_URL \|\| 'http:\/\/localhost:5000'/);
  assert.match(authSource, /import \{ API_URL \} from '\.\.\/api\/axios'/);
  assert.doesNotMatch(authSource, /import\.meta\.env\.VITE_API_URL/);
  for (const variable of ["VITE_API_URL", "VITE_EMAILJS_SERVICE_ID", "VITE_EMAILJS_TEMPLATE_ID", "VITE_EMAILJS_PUBLIC_KEY"]) {
    assert.match(example, new RegExp(`^${variable}=`, "m"));
  }
  assert.match(landingSource, /VITE_EMAILJS_SERVICE_ID/);
});

test("npm scripts keep the live provider acceptance suite opt-in", async () => {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const runner = await readFile(new URL("../scripts/run-regression-tests.js", import.meta.url), "utf8");
  assert.equal(pkg.scripts.test, "npm run test:regression");
  assert.equal(pkg.scripts["test:acceptance"], "node tests/acceptance.test.js");
  assert.match(runner, /name !== "acceptance\.test\.js"/);
});

test("server waits for MongoDB before listening for production traffic", async () => {
  const source = await readFile(new URL("../index.js", import.meta.url), "utf8");
  assert.match(source, /await connectDB\(\)/);
  assert.ok(source.indexOf("await connectDB()") < source.indexOf("app.listen("));
});
