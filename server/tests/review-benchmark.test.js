import test from "node:test";
import assert from "node:assert/strict";
import { REVIEW_BENCHMARK_CASES } from "../benchmarks/review-cases.js";
import { evaluateBenchmarkResponses } from "../benchmarks/evaluate.js";
import { readFile } from "node:fs/promises";

test("benchmark dataset covers every supported review language and review domain", async () => {
  const policy = await import("../services/requestPolicy.js");
  const languages = new Set(REVIEW_BENCHMARK_CASES.map((item) => item.language));
  assert.deepEqual([...languages].sort(), [...policy.SUPPORTED_REVIEW_LANGUAGES].sort());
  assert.ok(REVIEW_BENCHMARK_CASES.some((item) => item.id.includes("prompt-injection")));
  assert.ok(REVIEW_BENCHMARK_CASES.some((item) => item.id.includes("syntax")));
  assert.ok(REVIEW_BENCHMARK_CASES.some((item) => item.expectedFindings.some((finding) => finding.category === "security")));
  assert.ok(REVIEW_BENCHMARK_CASES.some((item) => item.expectedFindings.some((finding) => finding.category === "concurrency")));
  assert.ok(REVIEW_BENCHMARK_CASES.some((item) => item.expectedFindings.some((finding) => finding.category === "resource-management")));
});

test("benchmark evaluator reports precision, recall, severity, complexity, patch and reliability metrics", () => {
  const fixture = [{
    id: "sample", expectedFindings: [{ category: "logic", issueType: "bug", severities: ["medium"] }],
    complexity: { time: "O(n)", space: "O(1)" }, patchOutcome: "automatic",
  }];
  const report = evaluateBenchmarkResponses(fixture, [{ id: "sample", response: {
    findings: [{ category: "logic", issueType: "bug", severity: "medium", patch: { status: "ready" } }],
    recommendations: [], healthScore: 90, scoreBreakdown: {}, reviewedSourceId: "source-hash",
    complexityAnalysis: { original: { timeComplexity: { value: "O(n)" }, auxiliarySpace: { value: "O(1)" } } },
  } }]);
  assert.equal(report.precision, 1);
  assert.equal(report.recall, 1);
  assert.equal(report.severityAccuracy, 1);
  assert.equal(report.complexityAccuracy, 1);
  assert.equal(report.patchSuccess, 1);
  assert.equal(report.responseReliability, 1);
});

test("live benchmark is gated and hard-limits requests and tokens", async () => {
  const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const script = await readFile(new URL("../scripts/benchmark-live.js", import.meta.url), "utf8");
  assert.match(packageJson.scripts["benchmark:live"], /benchmark-live/);
  assert.match(script, /RUN_LIVE_REVIEW_BENCHMARK !== "1"/);
  assert.match(script, /Math\.min\(5/);
  assert.match(script, /GROQ_MAX_TOTAL_ATTEMPTS = "1"/);
  assert.match(script, /GROQ_MAX_COMPLETION_TOKENS = "4000"/);
});
