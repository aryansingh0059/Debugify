import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyProviderFailure,
  getGroqRetryConfig,
  parseAIJson,
  runModelFallback,
  selectCompatibleModels,
  validateAndRepair,
} from "../services/groqService.js";

const source = "const value = 1;";
const validOutput = (overrides = {}) => JSON.stringify({
  language: "JavaScript",
  summary: "No confirmed defects were found in this snippet.",
  findings: [],
  recommendations: [],
  timeComplexity: { value: "O(1)", explanation: "Fixed operation count." },
  spaceComplexity: { value: "O(1)", explanation: "Fixed auxiliary storage." },
  ...overrides,
});
const parseAndValidate = (content) => validateAndRepair(parseAIJson(content), 1, source, "javascript");
const config = (overrides = {}) => ({
  requestTimeoutMs: 5000,
  maxAttemptsPerModel: 2,
  maxTotalAttempts: 6,
  totalBudgetMs: 10000,
  maxCompletionTokens: 100,
  recoveryMaxTokens: 500,
  maxRecoveryAttempts: 1,
  backoffBaseMs: 10,
  backoffMaxMs: 100,
  ...overrides,
});

test("selects available compatible text models in configured priority order", () => {
  const records = [
    { id: "text-second", active: true, supported_endpoints: ["/v1/chat/completions"] },
    { id: "whisper-large-v3", active: true },
    { id: "text-first", active: true },
    { id: "inactive", active: false },
    { id: "guard-model", active: true },
    { id: "embeddings-model", active: true, supported_endpoints: ["/v1/embeddings"] },
  ];
  assert.deepEqual(selectCompatibleModels(["text-first", "text-second"], records), ["text-first", "text-second"]);
  assert.deepEqual(selectCompatibleModels(["missing"], records), ["text-second"]);
  assert.deepEqual(selectCompatibleModels(["missing"], []), []);
});

test("retry configuration is bounded and reads per-request and total-budget settings", () => {
  assert.deepEqual(getGroqRetryConfig({
    GROQ_REQUEST_TIMEOUT_MS: "18000",
    GROQ_MAX_ATTEMPTS_PER_MODEL: "3",
    GROQ_MAX_TOTAL_ATTEMPTS: "8",
    GROQ_REVIEW_TIME_BUDGET_MS: "50000",
    GROQ_MAX_COMPLETION_TOKENS: "5000",
    GROQ_RECOVERY_MAX_TOKENS: "7000",
  }), {
    requestTimeoutMs: 18000,
    maxAttemptsPerModel: 3,
    maxTotalAttempts: 8,
    totalBudgetMs: 50000,
    maxCompletionTokens: 5000,
    recoveryMaxTokens: 7000,
    maxRecoveryAttempts: 1,
    backoffBaseMs: 250,
    backoffMaxMs: 4000,
  });
  assert.equal(getGroqRetryConfig({ GROQ_MAX_TOTAL_ATTEMPTS: "999" }).maxTotalAttempts, 15);
});

test("classifies provider errors without needing to expose their raw messages", () => {
  assert.equal(classifyProviderFailure({ status: 401 }).category, "authentication_error");
  assert.equal(classifyProviderFailure({ status: 404, code: "model_not_found" }).category, "model_unavailable");
  assert.equal(classifyProviderFailure({ status: 429 }).category, "rate_limit");
  assert.equal(classifyProviderFailure({ isTimeout: true }).category, "timeout");
  assert.equal(classifyProviderFailure({ status: 400, code: "invalid_request_error" }).category, "invalid_request");
  assert.equal(classifyProviderFailure({ code: "ECONNRESET" }).category, "network_error");
});

test("returns a strictly validated response and structured token diagnostics on success", async () => {
  const diagnostics = [];
  const result = await runModelFallback({
    models: ["text-a"],
    invoke: async (_model, options) => {
      assert.equal(options.maxTokens, 100);
      return { content: validOutput(), finishReason: "stop", usage: { prompt_tokens: 20, completion_tokens: 30, total_tokens: 50 } };
    },
    parseAndValidate,
    config: config(),
    onDiagnostic: (event) => diagnostics.push(event),
  });
  assert.deepEqual(result.value.findings, []);
  assert.equal(result.model, "text-a");
  assert.deepEqual(diagnostics[0].tokenUsage, { promptTokens: 20, completionTokens: 30, totalTokens: 50 });
  assert.equal(diagnostics[0].category, "success");
});

test("retries malformed JSON once on the same model, then succeeds", async () => {
  let calls = 0;
  const result = await runModelFallback({
    models: ["text-a"],
    invoke: async () => ({ content: ++calls === 1 ? "{bad json}" : validOutput(), finishReason: "stop" }),
    parseAndValidate,
    config: config(),
    sleep: async () => {},
    random: () => 0,
  });
  assert.equal(calls, 2);
  assert.deepEqual(result.diagnostics.map((entry) => entry.category), ["invalid_json", "success"]);
});

test("recovers from finish-reason truncation with a bounded token increase", async () => {
  const limits = [];
  let calls = 0;
  const result = await runModelFallback({
    models: ["text-a"],
    invoke: async (_model, options) => {
      limits.push(options.maxTokens);
      return ++calls === 1
        ? { content: '{"language":"JavaScript"', finishReason: "length" }
        : { content: validOutput(), finishReason: "stop" };
    },
    parseAndValidate,
    config: config(),
  });
  assert.equal(result.value.language, "JavaScript");
  assert.deepEqual(limits, [100, 150]);
  assert.equal(result.diagnostics[0].category, "truncated_response");
});

test("retries rate limits after respecting Retry-After within the budget", async () => {
  let calls = 0;
  let clock = 0;
  const delays = [];
  const error = Object.assign(new Error("provider throttled"), { status: 429, headers: { "retry-after": "2" } });
  const result = await runModelFallback({
    models: ["text-a"],
    invoke: async () => { if (++calls === 1) throw error; return { content: validOutput(), finishReason: "stop" }; },
    parseAndValidate,
    config: config({ totalBudgetMs: 5000 }),
    now: () => clock,
    sleep: async (ms) => { delays.push(ms); clock += ms; },
    random: () => 0,
  });
  assert.equal(result.model, "text-a");
  assert.deepEqual(delays, [2000]);
  assert.equal(result.diagnostics[0].category, "rate_limit");
});

test("uses a fallback model when Retry-After cannot fit but budget remains", async () => {
  const attempted = [];
  const error = Object.assign(new Error("throttled"), { status: 429, headers: { "retry-after": "5" } });
  const result = await runModelFallback({
    models: ["text-a", "text-b"],
    invoke: async (model) => {
      attempted.push(model);
      if (model === "text-a") throw error;
      return { content: validOutput(), finishReason: "stop" };
    },
    parseAndValidate,
    config: config({ totalBudgetMs: 1000 }),
  });
  assert.deepEqual(attempted, ["text-a", "text-b"]);
  assert.equal(result.model, "text-b");
});

test("moves to a fallback model after a timeout and after an unavailable model", async () => {
  for (const firstFailure of [
    Object.assign(new Error("timed out"), { isTimeout: true }),
    Object.assign(new Error("missing model"), { status: 404, code: "model_not_found" }),
  ]) {
    const attempted = [];
    const result = await runModelFallback({
      models: ["text-a", "text-b"],
      invoke: async (model) => {
        attempted.push(model);
        if (model === "text-a") throw firstFailure;
        return { content: validOutput(), finishReason: "stop" };
      },
      parseAndValidate,
      config: config({ maxAttemptsPerModel: 1 }),
    });
    assert.deepEqual(attempted, ["text-a", "text-b"]);
    assert.equal(result.model, "text-b");
  }
});

test("refreshes discovery once after model_not_found and respects refreshed priority", async () => {
  const attempted = [];
  let refreshes = 0;
  const result = await runModelFallback({
    models: ["text-a", "text-b"],
    invoke: async (model) => {
      attempted.push(model);
      if (model === "text-a") throw Object.assign(new Error("model missing"), { status: 404, code: "model_not_found" });
      return { content: validOutput(), finishReason: "stop" };
    },
    refreshModels: async () => { refreshes += 1; return ["text-c", "text-b"]; },
    parseAndValidate,
    config: config({ maxAttemptsPerModel: 1 }),
  });
  assert.deepEqual(attempted, ["text-a", "text-c"]);
  assert.equal(refreshes, 1);
  assert.equal(result.model, "text-c");
});

test("falls through after bounded schema failures and never accepts an invalid review", async () => {
  const attempted = [];
  const result = await runModelFallback({
    models: ["text-a", "text-b"],
    invoke: async (model) => {
      attempted.push(model);
      return { content: model === "text-a" ? validOutput({ findings: [{ line: 99, severity: "high", category: "logic", issue: "bad", fix: "bad" }] }) : validOutput(), finishReason: "stop" };
    },
    parseAndValidate,
    config: config(),
    sleep: async () => {},
  });
  assert.deepEqual(attempted, ["text-a", "text-a", "text-b"]);
  assert.equal(result.value.findings.length, 0);
});

test("returns an actionable controlled error after every model returns invalid JSON", async () => {
  await assert.rejects(runModelFallback({
    models: ["text-a"],
    invoke: async () => ({ content: "provider-private-payload", finishReason: "stop" }),
    parseAndValidate,
    config: config(),
    sleep: async () => {},
  }), (error) => {
    assert.equal(error.code, "GROQ_INVALID_JSON");
    assert.match(error.message, /unreadable review output/);
    assert.ok(error.details.every((item) => !("message" in item) && !("content" in item)));
    return true;
  });
});

test("authentication and invalid-request failures stop without retrying other models", async () => {
  for (const providerError of [
    Object.assign(new Error("private provider details"), { status: 401 }),
    Object.assign(new Error("private provider details"), { status: 400, code: "invalid_request_error" }),
  ]) {
    let calls = 0;
    await assert.rejects(runModelFallback({
      models: ["text-a", "text-b"],
      invoke: async () => { calls += 1; throw providerError; },
      parseAndValidate,
      config: config(),
    }), (error) => {
      assert.doesNotMatch(error.message, /private provider details/);
      assert.ok([401, 502].includes(error.status));
      assert.ok(error.details.every((item) => !("message" in item)));
      return true;
    });
    assert.equal(calls, 1);
  }
});

test("does not retry beyond the total time budget", async () => {
  let clock = 0;
  let calls = 0;
  await assert.rejects(runModelFallback({
    models: ["text-a"],
    invoke: async () => { calls += 1; clock += 800; throw Object.assign(new Error("network down"), { code: "ECONNRESET" }); },
    parseAndValidate,
    config: config({ totalBudgetMs: 1000, requestTimeoutMs: 1000, backoffBaseMs: 600, backoffMaxMs: 600 }),
    now: () => clock,
    sleep: async (ms) => { clock += ms; },
    random: () => 0,
  }), (error) => {
    assert.equal(error.code, "GROQ_RETRY_BUDGET_EXHAUSTED");
    assert.ok(error.details.some((item) => item.category === "retry_budget_exhausted"));
    return true;
  });
  assert.equal(calls, 1);
});

test("an already-cancelled review makes no provider attempts", async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  await assert.rejects(runModelFallback({
    models: ["text-a"], signal: controller.signal,
    invoke: async () => { calls += 1; return { content: validOutput() }; },
    parseAndValidate, config: config(),
  }), { code: "REQUEST_CANCELLED" });
  assert.equal(calls, 0);
});

test("cancellation while a provider attempt is pending prevents fallback", async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(runModelFallback({
    models: ["text-a", "text-b"], signal: controller.signal,
    invoke: async () => {
      calls += 1;
      controller.abort();
      throw Object.assign(new Error("transport aborted"), { code: "ECONNRESET" });
    },
    parseAndValidate, config: config(),
  }), { code: "REQUEST_CANCELLED" });
  assert.equal(calls, 1);
});

test("cancellation during retry backoff prevents another attempt", async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(runModelFallback({
    models: ["text-a", "text-b"], signal: controller.signal,
    invoke: async () => { calls += 1; throw Object.assign(new Error("network down"), { code: "ECONNRESET" }); },
    parseAndValidate, config: config(),
    sleep: async () => { controller.abort(); },
    random: () => 0,
  }), { code: "REQUEST_CANCELLED" });
  assert.equal(calls, 1);
});
