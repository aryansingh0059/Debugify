import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { computeReviewMetrics, scoreStatus } from "../services/reviewMetrics.js";
import { validateAndRepair } from "../services/groqService.js";

const finding = (severity, overrides = {}) => ({
  line: 1, startLine: 1, endLine: 1, category: "logic", severity,
  issue: `${severity} independent issue`, certainty: "confirmed", ...overrides,
});

test("applies the required per-severity weights and reports severity counts", () => {
  const expected = [
    ["critical", 30, 70], ["high", 20, 80], ["medium", 10, 90], ["low", 5, 95],
  ];
  for (const [severity, weight, beforeCap] of expected) {
    const result = computeReviewMetrics([finding(severity)]);
    assert.equal(result.scoreBreakdown.totalDeduction, weight, severity);
    assert.equal(result.scoreBreakdown.beforeCaps, beforeCap, severity);
    assert.equal(result.severityCounts[severity], 1, severity);
  }
  assert.equal(computeReviewMetrics([finding("critical")]).score, 39);
});

test("uses all score status threshold boundaries", () => {
  const thresholds = [
    [100, "EXCELLENT"], [90, "EXCELLENT"], [89, "GOOD"], [80, "GOOD"],
    [79, "FAIR"], [60, "FAIR"], [59, "NEEDS WORK"], [40, "NEEDS WORK"],
    [39, "CRITICAL RISK"], [0, "CRITICAL RISK"],
  ];
  for (const [score, status] of thresholds) assert.equal(scoreStatus(score), status);
});

test("caps confirmed critical and high findings at the required maxima", () => {
  const critical = computeReviewMetrics([finding("critical")]);
  assert.equal(critical.score, 39);
  assert.equal(critical.scoreBreakdown.appliedCap, 39);
  const high = computeReviewMetrics([finding("high")]);
  assert.equal(high.score, 59);
  assert.equal(high.scoreBreakdown.appliedCap, 59);
});

test("syntax invalidity and confirmed nontermination cap at 39, possible risk at 59", () => {
  const syntax = computeReviewMetrics([], [], { syntaxStatus: "invalid" });
  assert.equal(syntax.score, 39);
  assert.match(syntax.scoreBreakdown.caps[0].reason, /syntax/);
  const syntaxFinding = computeReviewMetrics([finding("low", { category: "compile-error" })]);
  assert.equal(syntaxFinding.score, 39, "a confirmed compiler diagnostic imposes the syntax cap");
  const confirmed = computeReviewMetrics([], [], {
    complexityAnalysis: { original: { terminationRisk: "confirmed-unintended" } },
  });
  assert.equal(confirmed.score, 39);
  const possible = computeReviewMetrics([], [], {
    complexityAnalysis: { original: { terminationRisk: "possible-unintended" } },
  });
  assert.equal(possible.score, 59);
  const strictest = computeReviewMetrics([finding("critical")], [], { syntaxStatus: "invalid" });
  assert.equal(strictest.score, 39);
  assert.equal(strictest.scoreBreakdown.caps.length, 2);
  assert.equal(strictest.scoreBreakdown.totalDeduction, 30, "caps constrain the result; they are not extra deductions");
});

test("deduplicates same root cause at one location but preserves independent defects", () => {
  const findings = [
    finding("critical", { rootCause: "same underlying defect", issue: "First symptom" }),
    finding("high", { rootCause: "same underlying defect", issue: "Second symptom" }),
    finding("medium", { rootCause: "another defect", issue: "Independent issue on the same line" }),
    finding("low", { rootCause: "same underlying defect", line: 2, startLine: 2, endLine: 2, issue: "Same cause elsewhere" }),
  ];
  const result = computeReviewMetrics(findings);
  assert.equal(result.scoreBreakdown.totalDeduction, 45, "30 + 10 + 5; the same-location root cause deducts once");
  assert.equal(result.scoreBreakdown.deductions.length, 3);
  assert.equal(result.severityCounts.high, 1);
  assert.equal(result.severityCounts.medium, 1);
  assert.equal(result.severityCounts.low, 1);
  assert.equal(result.score, 39, "the confirmed critical cap applies after deductions");
});

test("same-line distinct issues remain separate and optional recommendations deduct zero", () => {
  const findings = [
    finding("medium", { issue: "Issue A", rootCause: "cause a" }),
    finding("medium", { issue: "Issue B", rootCause: "cause b" }),
  ];
  const result = computeReviewMetrics(findings, [{ title: "Optional hardening" }, { title: "Optional improvement" }]);
  assert.equal(result.scoreBreakdown.totalDeduction, 20);
  assert.equal(result.scoreBreakdown.deductions.length, 2);
  assert.equal(result.suggestions, 2);
  assert.equal(result.scoreBreakdown.recommendationDeduction, 0);
  assert.equal(result.score, computeReviewMetrics(findings, []).score);
});

test("context-dependent metadata receives severity deductions but does not trigger confirmed caps", () => {
  const result = computeReviewMetrics([finding("high", { certainty: "context-dependent" })]);
  assert.equal(result.scoreBreakdown.totalDeduction, 20);
  assert.equal(result.score, 80);
  assert.deepEqual(result.scoreBreakdown.caps, []);
  assert.equal(result.scoreBreakdown.certaintyCounts["context-dependent"], 1);
  const criticalRisk = computeReviewMetrics([finding("critical", { certainty: "context-dependent" })]);
  assert.equal(criticalRisk.score, 70, "context-dependent critical severity deducts weight but does not trigger the confirmed cap");
});

test("issue type is independent of severity: confirmed medium and low defects count as bugs", () => {
  const medium = computeReviewMetrics([finding("medium", { issueType: "bug" })]);
  const low = computeReviewMetrics([finding("low", { issueType: "bug" })]);
  assert.equal(medium.bugs, 1);
  assert.equal(medium.warnings, 0);
  assert.equal(low.bugs, 1);
  assert.equal(low.warnings, 0);
  assert.equal(medium.scoreBreakdown.totalDeduction, 10);
  assert.equal(low.scoreBreakdown.totalDeduction, 5);
});

test("context-dependent risks remain warnings independently of severity and recommendations", () => {
  const result = computeReviewMetrics([
    finding("high", { issueType: "risk", certainty: "context-dependent" }),
    finding("low", { issueType: "risk", certainty: "context-dependent", issue: "Another uncertain condition" }),
  ], [{ title: "Optional", description: "Optional recommendation" }]);
  assert.equal(result.bugs, 0);
  assert.equal(result.warnings, 2);
  assert.equal(result.suggestions, 1);
  assert.equal(result.scoreBreakdown.totalDeduction, 25);
});

test("legacy findings infer issueType from certainty while explicit values are validated", () => {
  const source = (certainty, issueType) => ({
    language: "JavaScript", summary: "Review complete.", findings: [{ line: 1, severity: "low", category: "logic", certainty, ...(issueType ? { issueType } : {}), issue: "Potential defect.", fix: "Check the condition." }], recommendations: [],
    timeComplexity: { value: "O(1)", explanation: "Constant work." }, spaceComplexity: { value: "O(1)", explanation: "Constant storage." },
  });
  assert.equal(validateAndRepair(source("confirmed"), 1).findings[0].issueType, "bug");
  assert.equal(validateAndRepair(source("context-dependent"), 1).findings[0].issueType, "risk");
  assert.throws(() => validateAndRepair(source("confirmed", "warning"), 1), /issueType is unsupported/);
  assert.throws(() => validateAndRepair(source("context-dependent", "bug"), 1), /issueType contradicts certainty/);
});

test("legacy response fields normalize as confirmed and preserve complexity compatibility", () => {
  const response = validateAndRepair({
    language: "JavaScript", summary: "One reported issue.", findings: [{
      line: 1, severity: "high", category: "logic", issue: "An unsafe condition is present.", fix: "Correct the condition.",
    }], recommendations: [],
    timeComplexity: { value: "O(1)", explanation: "Constant work." },
    spaceComplexity: { value: "O(1)", explanation: "Constant auxiliary storage." },
  }, 1);
  assert.equal(response.findings[0].certainty, "confirmed");
  assert.equal(response.complexityAnalysis.original.terminationRisk, "none");
  const metrics = computeReviewMetrics(response.findings, response.recommendations, { complexityAnalysis: response.complexityAnalysis });
  assert.equal(metrics.score, 59);
});

test("validator rejects unsupported certainty and termination risk metadata", () => {
  const basic = {
    language: "JavaScript", summary: "Review done.", findings: [{
      line: 1, severity: "medium", category: "logic", issue: "A defect exists.", fix: "Fix it.", certainty: "maybe",
    }], recommendations: [],
    timeComplexity: { value: "O(1)", explanation: "Constant work." },
    spaceComplexity: { value: "O(1)", explanation: "Constant space." },
  };
  assert.throws(() => validateAndRepair(basic, 1), /certainty is unsupported/);
});

test("duplicate normalized findings keep confirmed certainty when one duplicate is contextual", () => {
  const response = validateAndRepair({
    language: "JavaScript", summary: "One issue.", findings: [
      { line: 1, severity: "high", category: "security", certainty: "context-dependent", issue: "Authorization depends on omitted middleware.", fix: "Confirm route protection in context." },
      { line: 1, severity: "high", category: "security", certainty: "confirmed", issue: "Authorization depends on omitted middleware.", fix: "Confirm route protection in context." },
    ], recommendations: [],
    timeComplexity: { value: "O(1)", explanation: "Constant work." },
    spaceComplexity: { value: "O(1)", explanation: "Constant space." },
  }, 1);
  assert.equal(response.findings.length, 1);
  assert.equal(response.findings[0].certainty, "confirmed");
});

test("validator rejects an unsupported termination-risk state", () => {
  const response = {
    language: "JavaScript", summary: "Review done.", findings: [], recommendations: [],
    timeComplexity: { value: "O(n)", explanation: "Linear scan." },
    spaceComplexity: { value: "O(1)", explanation: "Constant auxiliary space." },
    complexityAnalysis: {
      original: {
        status: "analyzed", target: "Submitted snippet", terminationRisk: "maybe",
        timeComplexity: { status: "analyzed", value: "O(n)", explanation: "Linear scan.", assumptions: [], cases: { bestCase: null, averageCase: null, worstCase: "O(n)" } },
        auxiliarySpace: { status: "analyzed", value: "O(1)", explanation: "Constant auxiliary space.", assumptions: [] },
      },
    },
  };
  assert.throws(() => validateAndRepair(response, 1), /terminationRisk is unsupported/);
});

test("ReviewPanel shows backend breakdown and heuristic limitations", async () => {
  const source = await readFile(new URL("../../client/src/components/ReviewPanel.jsx", import.meta.url), "utf8");
  assert.match(source, /HEALTH SCORE BREAKDOWN/);
  assert.match(source, /recommendationDeduction/);
  assert.match(source, /scoreBreakdown\.caps/);
  assert.match(source, /not a correctness or security guarantee/);
});
