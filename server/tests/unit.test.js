/**
 * Debugify — Pure Unit Tests (no network required)
 * Tests the core logic functions from groqService.js in isolation.
 *
 * Run from: d:\Code Review\server\
 *   node tests/unit.test.js
 */

import { computeReviewMetrics as computeMetrics } from "../services/reviewMetrics.js";

// ─── Inline copies of pure functions ────────────────────────────────────────

const parseAIJson = (text) => {
  if (!text || typeof text !== "string") throw new Error("empty content");
  let cleaned = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace)
    throw new Error("no JSON object found");
  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
};

// looksLikeCode heuristic (from routes/review.js)
const looksLikeCode = (text) => {
  const codePatterns = [
    /\b(function|def\s+\w|class\s+\w|if\s*\(|for\s*\(|while\s*\(|return\s|import\s|export\s|const\s|let\s|var\s|void\s|int\s|char\s|bool\s|public\s|private\s|static\s|SELECT\s|INSERT\s|UPDATE\s|DELETE\s|CREATE\s)/i,
    /[{};]\s*$/m,
    /=>\s*{|=>\s*\w/,
    /#include\s*</,
    /\/\/|\/\*|#\s+\w|--\s+\w/,
    /\(\s*\w+\s*\)\s*{/,
    /\b\w+\s*\([^)]*\)\s*;/,
    /::\w+|->|\+\+|--/,
  ];
  return codePatterns.some((p) => p.test(text));
};

// ─── Test runner ─────────────────────────────────────────────────────────────

let pass = 0;
let fail = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓  ${name}`);
    pass++;
  } catch (e) {
    console.log(`  ✗  ${name}`);
    console.log(`     → ${e.message}`);
    fail++;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || "assertion failed");
}

// ─── parseAIJson ─────────────────────────────────────────────────────────────

console.log("\n=== parseAIJson ===\n");

test("plain JSON object", () => {
  const r = parseAIJson('{"findings":[],"language":"JavaScript"}');
  assert(r.language === "JavaScript", `language=${r.language}`);
});

test("strips triple-backtick json fences", () => {
  const r = parseAIJson("```json\n{\"findings\":[{\"severity\":\"high\"}]}\n```");
  assert(r.findings[0].severity === "high", "severity not read");
});

test("strips triple-backtick fences without 'json' marker", () => {
  const r = parseAIJson("```\n{\"x\":42}\n```");
  assert(r.x === 42, `x=${r.x}`);
});

test("extracts JSON from prose prefix/suffix", () => {
  const r = parseAIJson('Here is the analysis: {"x":1} end of analysis.');
  assert(r.x === 1, `x=${r.x}`);
});

test("throws on completely non-JSON input", () => {
  let threw = false;
  try {
    parseAIJson("no json here at all");
  } catch {
    threw = true;
  }
  assert(threw, "should have thrown");
});

test("throws on empty string", () => {
  let threw = false;
  try {
    parseAIJson("");
  } catch {
    threw = true;
  }
  assert(threw, "should have thrown on empty string");
});

test("throws on malformed JSON inside braces", () => {
  let threw = false;
  try {
    parseAIJson("{bad json !!!}");
  } catch {
    threw = true;
  }
  assert(threw, "should have thrown on malformed JSON");
});

// ─── computeMetrics ──────────────────────────────────────────────────────────

console.log("\n=== computeMetrics ===\n");

test("empty findings → score 100, EXCELLENT, zeros", () => {
  const m = computeMetrics([], []);
  assert(m.score === 100, `score=${m.score}`);
  assert(m.status === "EXCELLENT", `status=${m.status}`);
  assert(m.bugs === 0, `bugs=${m.bugs}`);
  assert(m.warnings === 0, `warnings=${m.warnings}`);
  assert(m.suggestions === 0, `suggestions=${m.suggestions}`);
});

test("1 high finding → score 59, NEEDS WORK, bugs=1", () => {
  const m = computeMetrics([{ severity: "high" }], []);
  assert(m.score === 59, `score=${m.score}`);
  assert(m.status === "NEEDS WORK", `status=${m.status}`);
  assert(m.bugs === 1, `bugs=${m.bugs}`);
});

test("4 critical findings → score 0, CRITICAL RISK", () => {
  const f = [
    { severity: "critical" },
    { severity: "critical" },
    { severity: "critical" },
    { severity: "critical" },
  ];
  const m = computeMetrics(f, []);
  assert(m.score === 0, `score=${m.score} (expected 0)`);
  assert(m.status === "CRITICAL RISK", `status=${m.status}`);
  assert(m.bugs === 4, `bugs=${m.bugs}`);
});

test("3 high + 2 medium deduct 80 points, CRITICAL RISK", () => {
  const f = [
    { severity: "high" },
    { severity: "high" },
    { severity: "high" },
    { severity: "medium" },
    { severity: "medium" },
  ];
  const m = computeMetrics(f, []);
  assert(m.score === 20, `score=${m.score} (expected 20)`);
  assert(m.status === "CRITICAL RISK", `status=${m.status}`);
  assert(m.bugs === 5, `bugs=${m.bugs}; medium confirmed defects are bugs too`);
  assert(m.warnings === 0, `warnings=${m.warnings}`);
});

test("5 medium = 50 penalty → score 50, NEEDS WORK", () => {
  const f = Array.from({ length: 5 }, (_, i) => ({ severity: "medium", issue: `issue ${i}`, line: i + 1 }));
  const m = computeMetrics(f, []);
  assert(m.score === 50, `score=${m.score}`);
  assert(m.status === "NEEDS WORK", `status=${m.status}`);
  assert(m.bugs === 5, `bugs=${m.bugs}; severity does not determine issue type`);
  assert(m.warnings === 0, `warnings=${m.warnings}`);
});

test("3 medium = 30 penalty → score 70, FAIR", () => {
  const f = Array.from({ length: 3 }, (_, i) => ({ severity: "medium", issue: `issue ${i}`, line: i + 1 }));
  const m = computeMetrics(f, []);
  assert(m.score === 70, `score=${m.score}`);
  assert(m.status === "FAIR", `status=${m.status}`);
});

test("recommendations count as suggestions", () => {
  const m = computeMetrics([], [{ id: "r1" }, { id: "r2" }, { id: "r3" }]);
  assert(m.suggestions === 3, `suggestions=${m.suggestions}`);
});

test("confirmed low severity defect remains a bug", () => {
  const m = computeMetrics([{ severity: "low" }], []);
  assert(m.bugs === 1, `bugs=${m.bugs}`);
  assert(m.warnings === 0, `warnings=${m.warnings}`);
});

test("score never goes below 0", () => {
  const f = Array(10).fill({ severity: "critical" }); // 250 penalty
  const m = computeMetrics(f, []);
  assert(m.score === 0, `score=${m.score}`);
});

// ─── looksLikeCode heuristic ─────────────────────────────────────────────────

console.log("\n=== looksLikeCode ===\n");

test("'hello how are you' → false (plain prose)", () => {
  assert(!looksLikeCode("hello how are you today"), "should be false for prose");
});

test("C++ with #include → true", () => {
  assert(looksLikeCode("#include <iostream>\nusing namespace std;"), "should be true");
});

test("JavaScript function → true", () => {
  assert(
    looksLikeCode("function sum(a, b) { return a + b; }"),
    "should be true"
  );
});

test("Python def → true", () => {
  assert(looksLikeCode("def hello():\n    print('hi')"), "should be true");
});

test("SQL SELECT → true", () => {
  assert(looksLikeCode("SELECT id FROM users WHERE active = 1"), "should be true");
});

test("'hi bye ok' (< 10 chars per word) → false", () => {
  assert(!looksLikeCode("hi bye ok see you later friend"), "should be false");
});

// ─── Scoring boundary verification (matches the C++ 9-bug scenario) ──────────

console.log("\n=== Scenario: C++ with 9 bugs ===\n");

test("9 bugs (mix critical+high) → score<50, CRITICAL or NEEDS WORK", () => {
  // Minimum 6 of the 9 are critical/high severity
  const f = [
    { severity: "critical" }, // dangling pointer
    { severity: "critical" }, // out-of-bounds
    { severity: "critical" }, // uninitialized ptr
    { severity: "critical" }, // division by zero
    { severity: "high" },     // memory leak
    { severity: "high" },     // off-by-one
    { severity: "critical" }, // missing semicolon
    { severity: "high" },     // dangling ref
    { severity: "medium" },   // pass by value
  ];
  const m = computeMetrics(f, []);
  assert(m.score < 50, `score=${m.score} (expected <50)`);
  assert(
    m.status === "CRITICAL RISK" || m.status === "NEEDS WORK",
    `status=${m.status}`
  );
  assert(m.bugs >= 6, `bugs=${m.bugs} (expected >=6)`);
  console.log(`     score=${m.score}, status=${m.status}, bugs=${m.bugs}, warnings=${m.warnings}`);
});

// ─── PostValidate recommendation filtering ────────────────────────────────────

import { postValidate, extractCandidateIdentifiers } from "../services/groqService.js";

console.log("\n=== postValidate Recommendation Filtering ===\n");

test("Keeps recommendations with ordinary English words ('Use environment variables for secrets')", () => {
  const code = "const secretKey = '12345';\nconsole.log(secretKey);";
  const validated = {
    findings: [],
    recommendations: [
      {
        line: 1,
        title: "Use environment variables for secrets",
        description: "Prefer environment variables over hardcoded values for handling sensitive data and avoiding unnecessary exposure.",
      },
    ],
  };

  const result = postValidate(validated, code, 2);
  assert(result.recommendations.length === 1, `Expected 1 recommendation kept, got ${result.recommendations.length}`);
  assert(
    result.recommendations[0].title === "Use environment variables for secrets",
    "Title should match"
  );
});

test("Keeps recommendations with ordinary English words ('Avoid using eval')", () => {
  const code = "const result = calculate(10);";
  const validated = {
    findings: [],
    recommendations: [
      {
        line: 1,
        title: "Avoid using eval",
        description: "Avoid using eval for mathematical expressions as it poses security risks.",
      },
    ],
  };

  const result = postValidate(validated, code, 1);
  assert(result.recommendations.length === 1, `Expected 1 recommendation kept, got ${result.recommendations.length}`);
});

test("Drops recommendation referencing backtick identifier not in code ('Rename `fooBar` to something clearer')", () => {
  const code = "function processData(x) { return x * 2; }";
  const validated = {
    findings: [],
    recommendations: [
      {
        line: 1,
        title: "Rename `fooBar` to something clearer",
        description: "The variable `fooBar` is ambiguous.",
      },
    ],
  };

  const result = postValidate(validated, code, 1);
  assert(result.recommendations.length === 0, `Expected recommendation to be dropped, got ${result.recommendations.length}`);
});

test("Keeps recommendation referencing backtick identifier when identifier is in code", () => {
  const code = "function processData(fooBar) { return fooBar * 2; }";
  const validated = {
    findings: [],
    recommendations: [
      {
        line: 1,
        title: "Rename `fooBar` to something clearer",
        description: "The parameter `fooBar` could have a more descriptive name.",
      },
    ],
  };

  const result = postValidate(validated, code, 1);
  assert(result.recommendations.length === 1, `Expected recommendation to be kept, got ${result.recommendations.length}`);
});

test("Drops recommendation referencing camelCase or function call identifier not in code", () => {
  const code = "const x = 10;";
  const validated = {
    findings: [],
    recommendations: [
      {
        line: 1,
        title: "Optimize calculateTotal() invocation",
        description: "Avoid calling calculateTotal() repeatedly in the render loop.",
      },
      {
        line: 1,
        title: "Check unhashedPassword",
        description: "Ensure unhashedPassword is never logged.",
      },
    ],
  };

  const result = postValidate(validated, code, 1);
  assert(result.recommendations.length === 0, `Expected both to be dropped, got ${result.recommendations.length}`);
});

// ─── Summary ─────────────────────────────────────────────────────────────────

console.log(
  `\n${fail === 0 ? "✅" : "❌"}  ${pass} passed, ${fail} failed\n`
);
process.exit(fail > 0 ? 1 : 0);
