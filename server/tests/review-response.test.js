import test from "node:test";
import assert from "node:assert/strict";
import { parseAIJson, validateAndRepair } from "../services/groqService.js";

const validReview = (overrides = {}) => ({
  language: "JavaScript",
  summary: "One issue was found.",
  findings: [{
    line: 2,
    startLine: 2,
    endLine: 2,
    severity: "high",
    category: "logic",
    issue: "The condition skips a valid item.",
    fix: "Use a strict upper bound.",
    originalLine: "  if (i <= values.length) {",
    fixedCode: "  if (i < values.length) {",
    replaceText: "  if (i < values.length) {",
  }],
  recommendations: [{ title: "Reduce repeated work", description: "Cache the computed value.", line: 1 }],
  timeComplexity: { value: "O(n)", explanation: "The loop visits each item once." },
  spaceComplexity: { value: "O(1)", explanation: "No input-sized data structure is allocated." },
  ...overrides,
});

const lines = 3;
const structuredComplexity = (overrides = {}) => ({
  original: {
    status: "analyzed",
    target: "Submitted snippet",
    terminationRisk: "none",
    timeComplexity: {
      status: "analyzed", value: "O(n)", explanation: "The loop visits each item once.",
      assumptions: [], cases: { bestCase: "O(n)", averageCase: "O(n)", worstCase: "O(n)" },
    },
    auxiliarySpace: {
      status: "analyzed", value: "O(1)", explanation: "No input-sized data structure is allocated.", assumptions: [],
    },
  },
  ...overrides,
});

test("accepts a valid structured review and keeps patch fields", () => {
  const normalized = validateAndRepair(validReview(), lines);
  assert.equal(normalized.findings.length, 1);
  assert.equal(normalized.findings[0].fixedCode, "  if (i < values.length) {");
  assert.equal(normalized.findings[0].startLine, 2);
  assert.equal(normalized.recommendations[0].title, "Reduce repeated work");
  assert.equal(normalized.timeComplexity.value, "O(n)");
});

test("accepts structured-only complexity and generates compatibility aliases", () => {
  const normalized = validateAndRepair(validReview({
    timeComplexity: undefined,
    spaceComplexity: undefined,
    complexityAnalysis: structuredComplexity(),
  }), lines);
  assert.deepEqual(normalized.timeComplexity, {
    value: "O(n)", explanation: "The loop visits each item once.",
  });
  assert.deepEqual(normalized.spaceComplexity, {
    value: "O(1)", explanation: "No input-sized data structure is allocated.",
  });
});

test("structured complexity overrides conflicting model-authored legacy aliases", () => {
  const normalized = validateAndRepair(validReview({
    timeComplexity: { value: "O(1)", explanation: "Conflicting legacy claim." },
    spaceComplexity: { value: "Unknown", explanation: "Conflicting legacy claim." },
    complexityAnalysis: structuredComplexity(),
  }), lines);
  assert.equal(normalized.timeComplexity.value, "O(n)");
  assert.equal(normalized.timeComplexity.explanation, normalized.complexityAnalysis.original.timeComplexity.explanation);
  assert.equal(normalized.spaceComplexity.value, "O(1)");
  assert.equal(normalized.spaceComplexity.explanation, normalized.complexityAnalysis.original.auxiliarySpace.explanation);
});

test("invalid structured complexity is rejected even when legacy aliases look valid", () => {
  assert.throws(() => validateAndRepair(validReview({
    complexityAnalysis: { original: { status: "analyzed" } },
  }), lines), /complexityAnalysis\.original\.target/);
});

test("non-terminating structured complexity maps to Unknown legacy aliases", () => {
  const complexityAnalysis = structuredComplexity({
    original: {
      status: "potentially-non-terminating", target: "Submitted snippet", terminationRisk: "possible-unintended",
      timeComplexity: {
        status: "potentially-non-terminating", value: null,
        explanation: "The loop boundary may not advance.", assumptions: [],
        cases: { bestCase: "O(1)", averageCase: null, worstCase: null },
      },
      auxiliarySpace: {
        status: "analyzed", value: "O(1)", explanation: "The loop uses fixed auxiliary storage.", assumptions: [],
      },
    },
  });
  const normalized = validateAndRepair(validReview({
    timeComplexity: undefined,
    spaceComplexity: undefined,
    complexityAnalysis,
  }), lines);
  assert.equal(normalized.timeComplexity.value, "Unknown");
  assert.equal(normalized.timeComplexity.explanation, "The loop boundary may not advance.");
  assert.equal(normalized.complexityAnalysis.original.terminationRisk, "possible-unintended");
});

test("parses Markdown-wrapped and prose-wrapped JSON", () => {
  const serialized = JSON.stringify(validReview());
  assert.equal(parseAIJson(`\`\`\`json\n${serialized}\n\`\`\``).language, "JavaScript");
  assert.equal(parseAIJson(`Review result:\n${serialized}\nDone.`).summary, "One issue was found.");
});

test("normalizes explicitly supported legacy response fields", () => {
  const old = validReview({
    findings: undefined,
    bugs: [{ line: 2, severity: "MEDIUM", category: "off-by-one", description: "Wrong bound.", explanation: "Adjust the loop.", fixedCode: "i < n" }],
    recommendations: undefined,
    suggestions: [{ impact: "Optimization", recommendation: "Cache the value.", line: 1 }],
    timeComplexity: undefined,
    timeComplexityValue: "O(n)",
    timeComplexityExplanation: "Linear traversal.",
    spaceComplexity: undefined,
    spaceComplexityValue: "O(1)",
    spaceComplexityExplanation: "Constant extra space.",
  });
  const normalized = validateAndRepair(old, lines);
  assert.equal(normalized.findings[0].category, "logic");
  assert.equal(normalized.findings[0].issue, "Wrong bound.");
  assert.equal(normalized.findings[0].fix, "Adjust the loop.");
  assert.equal(normalized.recommendations[0].title, "Optimization");
});

test("rejects malformed and truncated JSON", () => {
  assert.throws(() => parseAIJson("{bad json}"), /malformed JSON/);
  assert.throws(() => parseAIJson('{"findings":['), /truncated/);
  assert.throws(() => parseAIJson(""), /empty or non-string/);
});

test("rejects missing required fields instead of manufacturing an empty review", () => {
  assert.throws(() => validateAndRepair({ language: "JavaScript", summary: "Looks good" }, lines), /findings must be an array/);
  assert.throws(() => validateAndRepair(validReview({ summary: " " }), lines), /summary/);
  assert.throws(() => validateAndRepair(validReview({ recommendations: undefined }), lines), /recommendations must be an array/);
});

test("rejects unsupported severity and categories", () => {
  assert.throws(() => validateAndRepair(validReview({ findings: [
    { ...validReview().findings[0], severity: "urgent" },
  ] }), lines), /severity is unsupported/);
  assert.throws(() => validateAndRepair(validReview({ findings: [
    { ...validReview().findings[0], category: "made-up-category" },
  ] }), lines), /category is unsupported/);
});

test("rejects out-of-bounds diagnostic line, but neutralizes unsafe patch ranges", () => {
  assert.throws(() => validateAndRepair(validReview({ findings: [
    { ...validReview().findings[0], line: 4 },
  ] }), lines), /outside the submitted source/);
  const [finding] = validateAndRepair(validReview({ findings: [
    { ...validReview().findings[0], startLine: 0, endLine: 9 },
  ] }), lines).findings;
  assert.equal(finding.isManual, true);
  assert.equal(finding.fixedCode, "");
  assert.equal(finding.searchText, undefined);
});

test("preserves bounded patch anchors when the AI line disagrees with its range", () => {
  const [finding] = validateAndRepair(validReview({ findings: [{
    ...validReview().findings[0],
    line: 1,
    startLine: 2,
    endLine: 2,
  }] }), lines).findings;
  assert.equal(finding.line, 1);
  assert.equal(finding.startLine, 2);
  assert.equal(finding.endLine, 2);
  assert.equal(finding.isManual, false);
});

test("corrects an out-of-bounds AI line only when its source anchor is unique", () => {
  const code = "int value = 0;\n  if (value == 0) {\n}";
  const [finding] = validateAndRepair(validReview({ findings: [{
    ...validReview().findings[0], line: 99, startLine: 2, endLine: 2,
    originalCode: "if (value == 0) {", originalLine: "if (value == 0) {",
  }] }), 3, code).findings;
  assert.equal(finding.line, 2);
  assert.equal(finding.isManual, false);
});

test("rejects out-of-bounds AI lines when the source anchor is repeated", () => {
  const code = "int value = 0;\nif (value == 0) {\nif (value == 0) {";
  assert.throws(() => validateAndRepair(validReview({ findings: [{
    ...validReview().findings[0], line: 99, originalLine: "if (value == 0) {", originalCode: undefined,
  }] }), 3, code), /cannot be resolved from a unique source anchor/);
});

test("repairs invalid range bounds only from a unique source anchor", () => {
  const code = "int value = 0;\n  if (value == 0) {\n}";
  const [finding] = validateAndRepair(validReview({ findings: [{
    ...validReview().findings[0], startLine: 0, endLine: 99,
    originalCode: "if (value == 0) {", originalLine: "if (value == 0) {",
  }] }), 3, code).findings;
  assert.equal(finding.startLine, 2);
  assert.equal(finding.endLine, 2);
  assert.equal(finding.isManual, false);
});

test("invalid replacement types disable only the patch, preserving the diagnosis", () => {
  const [finding] = validateAndRepair(validReview({ findings: [
    { ...validReview().findings[0], fixedCode: { code: "unsafe" } },
  ] }), lines).findings;
  assert.equal(finding.issue, "The condition skips a valid item.");
  assert.equal(finding.isManual, true);
  assert.equal(finding.fixedCode, "");
});

test("removes exact duplicate findings while preserving separate same-line issues", () => {
  const item = validReview().findings[0];
  const normalized = validateAndRepair(validReview({ findings: [item, { ...item }, { ...item, issue: "A different issue on the same line." }] }), lines);
  assert.equal(normalized.findings.length, 2);
});

test("allows an explicitly valid review with no findings", () => {
  const normalized = validateAndRepair(validReview({ findings: [] }), lines);
  assert.deepEqual(normalized.findings, []);
});

test("invalid analysis cannot normalize to a successful zero-finding response", () => {
  const invalid = validReview({ findings: [{ line: 1, issue: "Missing severity and category" }] });
  assert.throws(() => validateAndRepair(invalid, lines), /severity is unsupported/);
});
