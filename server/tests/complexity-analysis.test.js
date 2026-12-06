import test from "node:test";
import assert from "node:assert/strict";
import {
  validateAndRepair,
  qualifyComplexityForSyntax,
} from "../services/groqService.js";

const knownTime = (value, explanation = "The implementation performs the described operations.", cases = {}) => ({
  status: "analyzed",
  value,
  explanation,
  assumptions: [],
  cases: { bestCase: null, averageCase: null, worstCase: value, ...cases },
});
const knownSpace = (value, explanation = "Peak auxiliary storage is as stated.") => ({
  status: "analyzed", value, explanation, assumptions: [],
});
const dimension = (status, explanation, { time = false, value = null, cases = {} } = {}) => ({
  status, value, explanation, assumptions: [],
  ...(time ? { cases: { bestCase: null, averageCase: null, worstCase: null, ...cases } } : {}),
});
const review = ({
  status = "analyzed",
  time = knownTime("O(n)"),
  space = knownSpace("O(1)"),
  corrected,
} = {}) => ({
  language: "JavaScript",
  summary: "Review completed for the submitted snippet.",
  findings: [],
  recommendations: [],
  timeComplexity: { value: time.value ?? (time.status === "not-applicable" ? "N/A" : "Unknown"), explanation: time.explanation },
  spaceComplexity: { value: space.value ?? (space.status === "not-applicable" ? "N/A" : "Unknown"), explanation: space.explanation },
  complexityAnalysis: {
    original: { status, target: "Submitted snippet", timeComplexity: time, auxiliarySpace: space },
    ...(corrected ? { corrected } : {}),
  },
});

test("accepts constant, linear, logarithmic, quadratic and multi-input bounds", () => {
  for (const bound of ["O(1)", "O(n)", "O(log n)", "O(n²)", "O(n^2)", "O(n + m)", "O(n * m)", "O(n log n)"]) {
    const result = validateAndRepair(review({ time: knownTime(bound) }), 4);
    assert.equal(result.complexityAnalysis.original.timeComplexity.value, bound);
  }
});

test("accepts exponential and factorial bounds without assuming a small expression grammar", () => {
  for (const bound of ["O(2^n)", "O(n!)", "O(n log m + m)", "O(min(n, m) * log n)"]) {
    assert.equal(validateAndRepair(review({ time: knownTime(bound) }), 4).timeComplexity.value, bound);
  }
});

test("models quadratic Two Sum, hash Two Sum, recursive Fibonacci and merge sort benchmarks", () => {
  const cases = [
    { name: "quadratic two sum", time: "O(n²)", space: "O(1)" },
    { name: "hash two sum", time: "O(n)", space: "O(n)" },
    { name: "naive recursive Fibonacci", time: "O(2^n)", space: "O(n)" },
    { name: "merge sort", time: "O(n log n)", space: "O(n)" },
  ];
  for (const item of cases) {
    const parsed = validateAndRepair(review({ time: knownTime(item.time), space: knownSpace(item.space) }), 5);
    assert.equal(parsed.timeComplexity.value, item.time, item.name);
    assert.equal(parsed.spaceComplexity.value, item.space, item.name);
  }
});

test("retains best, average and worst cases only when supported", () => {
  const cases = { bestCase: "O(1)", averageCase: "O(log n)", worstCase: "O(n)" };
  const parsed = validateAndRepair(review({ time: knownTime("O(n)", "A linear scan may return early.", cases) }), 2);
  assert.deepEqual(parsed.complexityAnalysis.original.timeComplexity.cases, cases);
});

test("represents possible non-termination without inventing a finite worst-case bound", () => {
  const time = dimension("potentially-non-terminating", "The boundary may remain unchanged when the middle item is excluded.", {
    time: true, cases: { bestCase: "O(1)", worstCase: null },
  });
  const parsed = validateAndRepair(review({ status: "potentially-non-terminating", time }), 10);
  assert.equal(parsed.complexityAnalysis.original.timeComplexity.value, null);
  assert.equal(parsed.complexityAnalysis.original.timeComplexity.cases.worstCase, null);
  assert.equal(parsed.timeComplexity.value, "Unknown");
});

test("represents unconditional non-termination without executing the code", () => {
  const time = dimension("non-terminating", "The condition is constant true and no break or return is reachable.", { time: true });
  const parsed = validateAndRepair(review({ status: "non-terminating", time }), 2);
  assert.equal(parsed.complexityAnalysis.original.status, "non-terminating");
  assert.equal(parsed.timeComplexity.value, "Unknown");
});

test("marks syntactically invalid code not-executable while retaining justified auxiliary space", () => {
  const time = dimension("not-executable", "A syntax error prevents execution as written.", { time: true });
  const parsed = validateAndRepair(review({ status: "not-executable", time, space: knownSpace("O(1)") }), 2);
  assert.equal(parsed.complexityAnalysis.original.timeComplexity.value, null);
  assert.equal(parsed.complexityAnalysis.original.auxiliarySpace.value, "O(1)");
});

test("allows insufficient context without replacing it with O(1)", () => {
  const time = dimension("insufficient-context", "The cost of the omitted helper is unknown.", { time: true });
  const parsed = validateAndRepair(review({ status: "insufficient-context", time }), 2);
  assert.equal(parsed.timeComplexity.value, "Unknown");
  assert.equal(parsed.timeComplexity.value, "Unknown");
});

test("supports not-applicable and unknown states with explicit null values", () => {
  const time = dimension("not-applicable", "No runtime algorithm is present.", { time: true });
  const space = dimension("not-applicable", "No runtime storage is applicable.");
  const parsed = validateAndRepair(review({ status: "not-applicable", time, space }), 1);
  assert.equal(parsed.timeComplexity.value, "N/A");
  assert.equal(parsed.spaceComplexity.value, "N/A");

  const unknownTime = dimension("unknown", "The submitted context does not support a bound.", { time: true });
  const unknown = validateAndRepair(review({ status: "unknown", time: unknownTime }), 1);
  assert.equal(unknown.complexityAnalysis.original.timeComplexity.value, null);
  assert.notEqual(unknown.timeComplexity.value, "O(1)");
});

test("keeps corrected complexity separate, qualified as an estimate, and optional", () => {
  const corrected = {
    status: "analyzed", target: "Proposed binary-search boundary update", estimate: true,
    basis: "Assuming both boundaries advance past the inspected midpoint.",
    timeComplexity: knownTime("O(log n)"), auxiliarySpace: knownSpace("O(1)"),
  };
  const parsed = validateAndRepair(review({
    status: "potentially-non-terminating",
    time: dimension("potentially-non-terminating", "A boundary may fail to progress.", { time: true }),
    corrected,
  }), 9);
  assert.equal(parsed.complexityAnalysis.original.timeComplexity.value, null);
  assert.equal(parsed.complexityAnalysis.corrected.estimate, true);
  assert.equal(parsed.complexityAnalysis.corrected.timeComplexity.value, "O(log n)");
  const noCorrection = validateAndRepair(review(), 1);
  assert.equal(noCorrection.complexityAnalysis.corrected, undefined);
});

test("rejects unsupported states, finite claims for non-termination, and malformed bounds", () => {
  assert.throws(() => validateAndRepair(review({ status: "maybe" }), 1), /status is unsupported/);
  const badPotential = dimension("potentially-non-terminating", "May not progress.", { time: true, value: "O(log n)" });
  assert.throws(() => validateAndRepair(review({ status: "potentially-non-terminating", time: badPotential }), 1), /may not claim a finite value/);
  for (const bound of ["O()", "O(n", "O(n) words", "linear"]) {
    assert.throws(() => validateAndRepair(review({ time: knownTime(bound) }), 1), /asymptotic expression/);
  }
});

test("regenerates contradictory legacy aliases from structured complexity", () => {
  const data = review();
  data.timeComplexity.value = "O(1)";
  const parsed = validateAndRepair(data, 1);
  assert.equal(parsed.timeComplexity.value, parsed.complexityAnalysis.original.timeComplexity.value);
  assert.equal(parsed.timeComplexity.explanation, parsed.complexityAnalysis.original.timeComplexity.explanation);
});

test("normalizes Prompt 2 legacy complexity fields without fabricating a corrected result", () => {
  const legacy = {
    language: "JavaScript", summary: "Review completed.", findings: [], recommendations: [],
    timeComplexity: "O(n)", timeComplexityExplanation: "One pass.",
    spaceComplexity: "O(1)", spaceComplexityExplanation: "Fixed extra storage.",
  };
  const parsed = validateAndRepair(legacy, 2);
  assert.equal(parsed.complexityAnalysis.original.status, "analyzed");
  assert.equal(parsed.complexityAnalysis.original.timeComplexity.value, "O(n)");
  assert.equal(parsed.complexityAnalysis.corrected, undefined);
});

test("syntax-invalid status qualifies executable time bounds but preserves space estimates", () => {
  const parsed = validateAndRepair(review(), 2);
  const qualified = qualifyComplexityForSyntax(parsed, {
    status: "invalid", diagnostics: [{ message: "Unexpected token", line: 1 }],
  });
  assert.equal(qualified.complexityAnalysis.original.status, "not-executable");
  assert.equal(qualified.complexityAnalysis.original.timeComplexity.value, null);
  assert.equal(qualified.timeComplexity.value, "Unknown");
  assert.equal(qualified.complexityAnalysis.original.auxiliarySpace.value, "O(1)");
});

test("confirmed syntax errors qualify even a nontermination claim as not executable", () => {
  const parsed = validateAndRepair(review({
    status: "potentially-non-terminating",
    time: dimension("potentially-non-terminating", "A loop boundary may not advance.", { time: true }),
  }), 2);
  const qualified = qualifyComplexityForSyntax(parsed, { status: "invalid", diagnostics: [{ message: "Unexpected token" }] });
  assert.equal(qualified.complexityAnalysis.original.timeComplexity.status, "not-executable");
  assert.equal(qualified.complexityAnalysis.original.timeComplexity.value, null);
  assert.equal(qualified.complexityAnalysis.original.timeComplexity.cases.worstCase, null);
});

test("unavailable, unsupported, timeout and skipped syntax results do not invalidate bounds", () => {
  for (const status of ["unavailable", "unsupported", "timeout", "skipped", "error", "valid"]) {
    const parsed = validateAndRepair(review(), 2);
    const qualified = qualifyComplexityForSyntax(parsed, { status, diagnostics: [] });
    assert.equal(qualified.complexityAnalysis.original.status, "analyzed", status);
    assert.equal(qualified.timeComplexity.value, "O(n)", status);
  }
});

test("benchmark source fixtures document expected analysis without executing risky code", () => {
  const fixtures = [
    { name: "correct iterative binary search", source: "while (low <= high) { mid = (low + high) / 2; if (a[mid] === x) return mid; if (a[mid] < x) low = mid + 1; else high = mid - 1; }", state: "analyzed", time: "O(log n)", space: "O(1)" },
    { name: "non-progressing binary search", source: "while (low <= high) { mid = (low + high) / 2; if (a[mid] < x) low = mid; else high = mid; }", state: "potentially-non-terminating", time: null, space: "O(1)" },
    { name: "quadratic Two Sum", source: "for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) compare(i, j);", state: "analyzed", time: "O(n²)", space: "O(1)" },
    { name: "hash Two Sum", source: "for (x of values) map.set(x, true);", state: "analyzed", time: "O(n)", space: "O(n)" },
    { name: "recursive Fibonacci", source: "fib(n) = fib(n - 1) + fib(n - 2)", state: "analyzed", time: "O(2^n)", space: "O(n)" },
    { name: "merge sort", source: "split, recursively sort, then merge", state: "analyzed", time: "O(n log n)", space: "O(n)" },
    { name: "sequential different-size loops", source: "for i in n; for j in m", state: "analyzed", time: "O(n + m)", space: "O(1)" },
    { name: "dependent triangular loops", source: "for i in n; for j in i", state: "analyzed", time: "O(n²)", space: "O(1)" },
    { name: "omitted helper", source: "return externalHelper(input)", state: "insufficient-context", time: null, space: "O(1)" },
  ];
  assert.equal(fixtures.length, 9);
  assert.ok(fixtures.some((fixture) => fixture.state === "potentially-non-terminating"));
  assert.ok(fixtures.every((fixture) => fixture.source.length > 0));
});
