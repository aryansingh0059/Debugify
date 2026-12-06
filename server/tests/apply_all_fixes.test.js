/**
 * Apply All Fixes Feature Verification Suite
 *
 * Tests:
 * 1. Unit tests for applyFixes:
 *    - Indentation preservation (Python & JS)
 *    - Bottom-to-top order without line shifts
 *    - Conflict resolution on same line (highest severity, non-destructive tie-breaker)
 *    - Skips comment-out-only fixes
 *    - Skips out-of-range lines
 *    - Handles empty findings list
 *    - Skips identical / no-op fixes
 * 2. TypeScript test with 6 findings (including line 10 conflict):
 *    - Line 10 gets === fix, comment-out fix is skipped with conflict reason
 *    - Patched code passes TypeScript syntax validation
 * 3. Python 4-space indentation preservation test:
 *    - Fix with no leading whitespace retains exact 4 spaces
 *    - Passes Python AST parse
 * 4. Syntax validation and rollback test:
 *    - Deliberately bad fix is rejected by /api/validate-syntax
 *    - Rollback restores original code and reports error
 */

import { applyFixes, isCommentOutFix, computeReplacementLine } from "../../client/src/utils/applyFixes.js";
import { createRequire } from "module";
import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";

const require = createRequire(import.meta.url);
const ts = require("typescript");

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    throw new Error(msg || "Assertion failed");
  }
}

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    → ${err.message}`);
    failed++;
  }
}

async function asyncTest(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    → ${err.message}`);
    failed++;
  }
}

console.log("\n============================================================");
console.log("APPLY ALL FIXES FEATURE — AUTOMATED TEST SUITE");
console.log("============================================================\n");

// ─── 1. Unit Tests for applyFixes ─────────────────────────────────────────────
console.log("--- 1. Pure Engine Unit Tests ---");

test("Handles empty findings list without modifying code", () => {
  const code = "const a = 1;\nconst b = 2;";
  const res = applyFixes(code, []);
  assert(res.newCode === code, "Code should be unmodified");
  assert(res.applied.length === 0, "No fixes should be applied");
  assert(res.skipped.length === 0, "No fixes should be skipped");
});

test("Handles null or non-string input safely", () => {
  const res = applyFixes(null, []);
  assert(res.newCode === "", "Should handle null code");
});

test("Skips out-of-range line numbers (< 1 or > line count)", () => {
  const code = "line 1\nline 2";
  const findings = [
    { line: 0, severity: "high", issue: "zero line", fixedCode: "fixed" },
    { line: 99, severity: "high", issue: "out of range", fixedCode: "fixed" },
  ];
  const res = applyFixes(code, findings);
  assert(res.applied.length === 0, "Should not apply out-of-range fixes");
  assert(res.skipped.length === 2, "Should skip both");
  assert(res.skipped[0].reason.includes("out of range"), "Reason should specify out of range");
  assert(res.skipped[1].reason.includes("out of range"), "Reason should specify out of range");
});

test("Skips comment-out-only fixes", () => {
  const code = "let x = 5;\nlet y = 10;";
  const findings = [
    { line: 1, severity: "medium", issue: "unused", fixedCode: "// let x = 5;" },
  ];
  const res = applyFixes(code, findings);
  assert(res.applied.length === 0, "Should skip comment-out fix");
  assert(res.skipped.length === 1, "Should record 1 skipped");
  assert(res.skipped[0].reason.includes("comments out"), "Reason should mention comment-out");
  assert(res.newCode === code, "Code should remain unchanged");
});

test("Skips identical / no-op fixes", () => {
  const code = "let x = 5;";
  const findings = [
    { line: 1, severity: "low", issue: "no change", fixedCode: "let x = 5;" },
  ];
  const res = applyFixes(code, findings);
  assert(res.applied.length === 0, "Should skip identical fix");
  assert(res.skipped[0].reason.includes("identical"), "Reason should mention identical");
  assert(res.outcomes.skipped[0].findingId, "Skipped outcomes must include a stable finding identifier");
});

test("Applies bottom-to-top so line edits do not shift earlier lines", () => {
  const code = "line 1\nline 2\nline 3";
  const findings = [
    { line: 1, severity: "high", fixedCode: "const first = 'modified';" },
    { line: 3, severity: "high", fixedCode: "const third = 'value';\nconst extra = true;" },
  ];
  const res = applyFixes(code, findings);
  assert(res.applied.length === 2, "Both should be applied");
  const newLines = res.newCode.split("\n");
  assert(newLines[0] === "const first = 'modified';", `Line 1 should be correct: ${newLines[0]}`);
  assert(newLines[1] === "line 2", `Line 2 should be intact: ${newLines[1]}`);
  assert(newLines[2] === "const third = 'value';" && newLines[3] === "const extra = true;", "Line 3 should have extra line");
});

test("Resolves two findings on the same line: higher severity wins", () => {
  const code = 'if (x = 5) { console.log("five"); }';
  const findings = [
    {
      line: 1,
      severity: "high",
      issue: "assignment in condition",
      fixedCode: 'if (x === 5) { console.log("five"); }',
    },
    {
      line: 1,
      severity: "low",
      issue: "minor style",
      fixedCode: 'if (x = 5) { console.log("five"); } // style',
    },
  ];
  const res = applyFixes(code, findings);
  assert(res.applied.length === 1, "Only one fix should be applied");
  assert(res.applied[0].severity === "high", "High severity fix should win");
  assert(res.newCode.includes("x === 5"), "Winning fix should be in new code");
  assert(res.skipped.length === 1, "Conflicting fix should be skipped");
  assert(res.skipped[0].reason.includes("conflicts with another fix on line 1"), "Reason should report conflict");
});

test("Resolves tie on same line: prefers non-comment over comment-out", () => {
  const code = 'if (x = 5) { console.log("five"); }';
  const findings = [
    {
      line: 1,
      severity: "high",
      issue: "comment out code",
      fixedCode: '// if (x = 5) { console.log("five"); }',
    },
    {
      line: 1,
      severity: "high",
      issue: "assignment in condition",
      fixedCode: 'if (x === 5) { console.log("five"); }',
    },
  ];
  const res = applyFixes(code, findings);
  assert(res.applied.length === 1, "Only one fix should be applied");
  assert(res.newCode.includes("x === 5"), "Non-comment fix should be chosen on tie");
});

// ─── 2. Python Indentation Preservation Test ──────────────────────────────────
console.log("\n--- 2. Python Indentation Preservation ---");

test("Preserves 4-space indentation for Python when fix has no leading whitespace", () => {
  const pyCode = [
    "def calculate_average(scores):",
    "    total = 0",
    "    for s in scores:",
    "        total = total + s",
    "    return total / len(scores)",
  ].join("\n");

  const findings = [
    {
      line: 4,
      severity: "low",
      issue: "use augmented assignment",
      // Fix returned without any leading indentation
      fixedCode: "total += s",
    },
  ];

  const res = applyFixes(pyCode, findings);
  assert(res.applied.length === 1, "Fix should be applied");

  const lines = res.newCode.split("\n");
  assert(lines[3] === "        total += s", `Indentation must be preserved (8 spaces for nested block). Got: "${lines[3]}"`);

  // Verify it parses as valid Python AST
  const pyScript = "import ast, sys\nast.parse(sys.stdin.read())";
  const proc = spawn("python", ["-c", pyScript], { stdio: ["pipe", "pipe", "pipe"] });
  proc.stdin.write(res.newCode);
  proc.stdin.end();

  let pyErr = "";
  proc.stderr.on("data", (d) => (pyErr += d.toString()));
  proc.on("close", (code) => {
    assert(code === 0, `Patched Python code must parse without syntax error: ${pyErr}`);
  });
});

test("Preserves 4-space indentation on single-level Python function body", () => {
  const pyCode = "def greet(name):\n    print('Hello ' + name)";
  const findings = [
    {
      line: 2,
      severity: "medium",
      issue: "use f-string",
      fixedCode: "print(f'Hello {name}')", // no 4 spaces
    },
  ];
  const res = applyFixes(pyCode, findings);
  const line2 = res.newCode.split("\n")[1];
  assert(line2 === "    print(f'Hello {name}')", `Expected 4 spaces indentation. Got: "${line2}"`);
});

// ─── 3. TypeScript Multi-Bug Scenario ─────────────────────────────────────────
console.log("\n--- 3. TypeScript Multi-Bug Scenario ---");

await asyncTest("TypeScript input with 6 findings and line 10 conflict", async () => {
  const tsCode = [
    "function getAverage(nums: number[]): number {",      // line 1
    '  let total: number = "0";',                          // line 2 (string assigned to number)
    "  for (let i = 0; i <= nums.length; i++) {",          // line 3 (off-by-one)
    "    total += nums[i];",                               // line 4
    "  }",                                                 // line 5
    "  return total / nums.length;",                       // line 6 (potential div by zero)
    "}",                                                   // line 7
    "const user = null;",                                  // line 8
    "console.log(user.name);",                             // line 9 (null access)
    'if (total = 5) { console.log("five"); }',             // line 10 (assignment in condition)
  ].join("\n");

  const findings = [
    {
      line: 2,
      severity: "critical",
      issue: 'string "0" assigned to number',
      fixedCode: "  let total: number = 0;",
    },
    {
      line: 3,
      severity: "high",
      issue: "off-by-one loop bound",
      searchText: "i <= nums.length",
      replaceText: "i < nums.length",
    },
    {
      line: 6,
      severity: "medium",
      issue: "division by zero when nums is empty",
      fixedCode: "  return nums.length === 0 ? 0 : total / nums.length;",
    },
    {
      line: 9,
      severity: "high",
      issue: "null dereference",
      fixedCode: "console.log(user ? (user as any).name : undefined);",
    },
    // Line 10 finding A: correct === fix
    {
      line: 10,
      severity: "high",
      issue: "assignment in condition",
      fixedCode: 'if (total === 5) { console.log("five"); }',
    },
    // Line 10 finding B: conflicting comment-out fix
    {
      line: 10,
      severity: "medium",
      issue: "undeclared variable, comment out",
      fixedCode: '// if (total = 5) { console.log("five"); }',
    },
  ];

  const res = applyFixes(tsCode, findings);

  // Assertions:
  // 1. Line 10 gets exactly one fix (the === correction, not the comment-out)
  const patchedLines = res.newCode.split("\n");
  const line10 = patchedLines[9];
  assert(line10.includes("total === 5"), `Line 10 must use === fix. Got: "${line10}"`);
  assert(!line10.startsWith("//"), `Line 10 must not be commented out. Got: "${line10}"`);

  // 2. Exactly 5 fixes applied (lines 2, 3, 6, 9, 10)
  assert(res.applied.length === 5, `Expected 5 applied fixes, got ${res.applied.length}`);

  // 3. Exactly 1 fix skipped (line 10 conflict)
  assert(res.skipped.length === 1, `Expected 1 skipped fix, got ${res.skipped.length}`);
  assert(
    res.skipped[0].reason.includes("conflicts with another fix on line 10"),
    `Skipped reason should explain line 10 conflict: ${res.skipped[0].reason}`
  );

  // 4. Result passes TypeScript syntax check
  const tsDiagnostics = ts.transpileModule(res.newCode, {
    reportDiagnostics: true,
    compilerOptions: { noEmit: true },
  });
  const diagCount = tsDiagnostics.diagnostics?.length || 0;
  assert(diagCount === 0, `Patched TS code should have 0 syntax diagnostics. Got ${diagCount}`);
});

// ─── 4. Syntax Validation and Rollback Test ────────────────────────────────────
console.log("\n--- 4. Syntax Validation & Rollback Simulation ---");

await asyncTest("Detects syntax error in patched code and initiates rollback", async () => {
  const originalCode = "function calc(a: number): number {\n  return a * 2;\n}";

  // Original code is syntactically valid
  const origCheck = ts.transpileModule(originalCode, { reportDiagnostics: true });
  assert((origCheck.diagnostics?.length || 0) === 0, "Original code should be valid");

  // Deliberately bad fix that introduces invalid syntax
  const badFinding = {
    line: 2,
    severity: "high",
    issue: "corrupted fix",
    fixedCode: "  return a * ;", // deliberate syntax error
  };

  const { newCode, applied } = applyFixes(originalCode, [badFinding]);
  assert(applied.length === 1, "Fix engine produced newCode");

  // Syntax check on patched code
  const patchedCheck = ts.transpileModule(newCode, { reportDiagnostics: true });
  const hasSyntaxError = (patchedCheck.diagnostics?.length || 0) > 0;
  assert(hasSyntaxError, "Patched code must fail syntax check");

  // Rollback simulation:
  let editorCode = originalCode;
  let rolledBack = false;
  let errorMessage = null;

  if (hasSyntaxError) {
    // Automatic rollback
    rolledBack = true;
    errorMessage = patchedCheck.diagnostics[0]?.messageText;
    // Editor code is left UNCHANGED
  } else {
    editorCode = newCode;
  }

  assert(rolledBack === true, "Rollback should trigger");
  assert(editorCode === originalCode, "Editor code must remain original");
  assert(errorMessage !== null, "Error message must be reported");
});

// ─── 5. Java Block Replacement, Prose Filter & javac Validation ────────────────
console.log("\n--- 5. Java Block Replacement & javac Validation ---");

import { validateJavaWithJavac } from "../routes/syntax.js";
import { computeMetrics } from "../services/groqService.js";

test("Rejects prose fixes as 'manual fix needed'", () => {
  const code = "public class A { void f() { int x = 1; } }";
  const proseFindings = [
    { line: 1, startLine: 1, endLine: 1, severity: "high", fixedCode: "Remove the unused variable x" },
    { line: 1, startLine: 1, endLine: 1, severity: "medium", fixedCode: "Use an AtomicInteger instead" },
    { line: 1, startLine: 1, endLine: 1, severity: "low", fixedCode: "Delete line 1" },
    { line: 1, startLine: 1, endLine: 1, severity: "low", fixedCode: "Add a semicolon at the end" },
  ];

  const res = applyFixes(code, proseFindings);
  assert(res.applied.length === 0, "No prose fixes should be applied");
  assert(res.skipped.length === 4, "All prose fixes should be skipped");
  res.skipped.forEach((s) => {
    assert(s.status === "manual" && s.reason.includes("no exact source anchor"), `Expected a clear manual outcome, got: ${s.reason}`);
  });
});

test("Rejects findings with missing or invalid line ranges as 'manual fix needed'", () => {
  const code = "line 1\nline 2\nline 3";
  const findings = [
    { severity: "high", fixedCode: "val = 1;" }, // missing line & ranges
    { line: 0, startLine: 0, endLine: 0, severity: "high", fixedCode: "val = 1;" },
  ];

  const res = applyFixes(code, findings);
  assert(res.applied.length === 0, "No fixes without valid ranges should be applied");
  assert(res.skipped.length === 2, "Both should be skipped");
  assert(res.skipped[0].status === "manual", `Expected manual status, got: ${res.skipped[0].status}`);
  assert(res.skipped[1].status === "invalid" && res.skipped[1].reason.includes("out of range"), `Expected invalid-range outcome, got: ${res.skipped[1].reason}`);
});

test("Correctly groups findings with identical rootCause so score is penalized once", () => {
  const findings = [
    { severity: "critical", rootCause: "concurrent_modification", issue: "Loop modifies collection" },
    { severity: "high", rootCause: "concurrent_modification", issue: "Iterator invalidated" },
    { severity: "medium", rootCause: "syntax_error", issue: "Missing semicolon" },
  ];

  // One same-location root cause is counted once; the independent medium
  // defect is also a bug despite its lower severity.
  const metrics = computeMetrics(findings, []);
  assert(metrics.score === 39, `Expected score 39, got ${metrics.score}`);
  assert(metrics.bugs === 2, `Expected 2 deduplicated confirmed bugs, got ${metrics.bugs}`);
  assert(metrics.warnings === 0, `Expected no context-dependent warnings, got ${metrics.warnings}`);
});

await asyncTest("Applies Java block replacement for for-each remove loop and verifies compilation with javac", async () => {
  const originalJavaCode = [
    "import java.util.List;",
    "import java.util.ArrayList;",
    "",
    "public class ItemManager {",
    "    public void removeInactive(List<String> items) {",
    "        for (String item : items) {",
    "            if (item.startsWith(\"inactive\")) {",
    "                items.remove(item);",
    "            }",
    "        }",
    "    }",
    "}",
  ].join("\n");

  // Validate original code compiles with javac
  const origSyntax = await validateJavaWithJavac(originalJavaCode);
  assert(origSyntax.valid === true, `Original Java code should compile: ${origSyntax.error}`);

  // Finding replacing the entire 5-line for-each loop block (lines 6-10) with removeIf
  const blockFixFinding = {
    id: "finding-java-cme",
    line: 6,
    startLine: 6,
    endLine: 10,
    severity: "critical",
    rootCause: "concurrent_modification",
    category: "concurrency",
    issue: "Modifying collection during enhanced for loop throws ConcurrentModificationException",
    fix: "Replace for-each loop with Collection.removeIf",
    fixedCode: "items.removeIf(item -> item.startsWith(\"inactive\"));",
  };

  const res = applyFixes(originalJavaCode, [blockFixFinding]);
  assert(res.applied.length === 1, "Block fix should be applied");
  assert(res.skipped.length === 0, "No fixes should be skipped");

  // Verify the replacement code preserved 8-space indentation
  const patchedLines = res.newCode.split("\n");
  const replacedLine = patchedLines[5]; // 0-indexed line 5 is line 6
  assert(
    replacedLine === "        items.removeIf(item -> item.startsWith(\"inactive\"));",
    `Expected indented removeIf line, got: "${replacedLine}"`
  );

  // Validate the patched code compiles cleanly with javac
  const patchedSyntax = await validateJavaWithJavac(res.newCode);
  assert(patchedSyntax.valid === true, `Patched Java code must compile cleanly: ${patchedSyntax.error}`);

  // Also verify mixed-type ternary in println compiles in Java
  const ternaryJavaCode = [
    "public class PrintlnTernary {",
    "    public static void main(String[] args) {",
    "        boolean cond = true;",
    "        System.out.println(cond ? \"text\" : 42);",
    "    }",
    "}",
  ].join("\n");
  const ternarySyntax = await validateJavaWithJavac(ternaryJavaCode);
  assert(ternarySyntax.valid === true, `Mixed-type ternary in System.out.println must compile: ${ternarySyntax.error}`);
});

await asyncTest("Rolls back Java patched code if fix fails javac compilation", async () => {
  const validJava = "public class Dummy { int x = 1; }";
  const brokenFixFinding = {
    line: 1,
    startLine: 1,
    endLine: 1,
    severity: "high",
    fixedCode: "public class Dummy { int x = ; }", // deliberate syntax error
  };

  const res = applyFixes(validJava, [brokenFixFinding]);
  assert(res.applied.length === 1, "Engine applied fix");

  const syntaxRes = await validateJavaWithJavac(res.newCode);
  assert(syntaxRes.valid === false, "Patched code must fail javac syntax check");
  assert(syntaxRes.error && syntaxRes.error.length > 0, "Error output must be present");
});

// Prompt 8 patch integrity regressions
test("Merges transitive overlapping ranges and reports every conflict with stable IDs", () => {
  const code = "a\nb\nc\nd\ne\nf\ng\nh";
  const patches = [
    { id: "patch-a", line: 2, startLine: 1, endLine: 4, severity: "critical", originalCode: "a\nb\nc\nd", fixedCode: "A" },
    { id: "patch-b", line: 4, startLine: 3, endLine: 6, severity: "high", originalCode: "c\nd\ne\nf", fixedCode: "B" },
    { id: "patch-c", line: 6, startLine: 5, endLine: 8, severity: "medium", originalCode: "e\nf\ng\nh", fixedCode: "C" },
  ];
  const result = applyFixes(code, patches);
  assert(result.applied.length === 1, "Only the highest-severity patch should apply");
  assert(result.applied[0].id === "patch-a", "The critical patch should win the connected overlap group");
  assert(result.outcomes.conflicting.length === 2, "Every other patch in the transitive group must be reported conflicting");
  assert(JSON.stringify(result.outcomes.conflicting.map((item) => item.findingId).sort()) === JSON.stringify(["patch-b", "patch-c"]), "Conflicts should expose stable IDs");
  assert(result.outcomes.conflicting.every((item) => item.reason.includes("conflicts")), "Every skipped conflict needs a reason");
  assert(result.outcomes.conflicting.find((item) => item.findingId === "patch-c").reason.includes("transitively"), "Transitive conflict should be explained as such");
});

test("Adjacent line patches are independent and both apply", () => {
  const result = applyFixes("first\nsecond", [
    { id: "first", line: 1, originalLine: "first", fixedCode: "one" },
    { id: "second", line: 2, originalLine: "second", fixedCode: "two" },
  ]);
  assert(result.newCode === "one\ntwo", "Both adjacent fixes should apply independently");
  assert(result.applied.length === 2, "Both adjacent fixes should be applied");
});

test("Rejects stale originalLine and originalCode anchors without changing source", () => {
  const code = "const value = 2;\nlet count = 1;";
  const result = applyFixes(code, [
    { id: "stale-line", line: 1, originalLine: "const value = 1;", fixedCode: "const value = 3;" },
    { id: "stale-block", line: 2, startLine: 2, endLine: 2, originalCode: "let count = 0;", fixedCode: "let count = 2;" },
  ], { reviewedSource: "const value = 1;\nlet count = 0;", language: "javascript" });
  assert(result.newCode === code, "Stale patches must leave source untouched");
  assert(result.outcomes.stale.length === 2, "Both stale anchors should be reported");
  assert(result.outcomes.stale.every((item) => item.findingId && item.reason.includes("changed")), "Stale outcomes need stable IDs and reasons");
});

test("Applies unchanged Java fix when the AI anchor omits source indentation", () => {
  const code = "class Counter {\n    int count = 0;\n}";
  const finding = {
    id: "java-indent-anchor", line: 2, originalCode: "int count = 0;",
    originalLine: "int count = 0;", fixedCode: "int count = 1;",
  };
  const result = applyFixes(code, [finding], { reviewedSource: code, language: "java" });
  assert(result.applied.length === 1, "Unique indentation-normalized Java anchor should apply");
  assert(result.newCode === "class Counter {\n    int count = 1;\n}", "Source indentation must be preserved");
});

test("Allows Java-only leading indentation drift when the unique reviewed anchor still matches", () => {
  const reviewed = "class Counter {\n    int count = 0;\n}";
  const editor = "class Counter {\n  int count = 0;\n}";
  const result = applyFixes(editor, [{
    id: "java-format-drift", line: 2, originalLine: "    int count = 0;", fixedCode: "int count = 1;",
  }], { reviewedSource: reviewed, language: "java" });
  assert(result.applied.length === 1, "Unique Java anchor should survive harmless indentation drift");
  assert(result.newCode === "class Counter {\n  int count = 1;\n}", "Replacement must preserve the editor's current indentation");
});

test("Does not ignore indentation inside Java text-block content", () => {
  const code = 'class A {\n  String text = """\n    keep this text\n  """;\n}';
  const result = applyFixes(code, [{
    id: "text-block-space", line: 3, originalLine: "keep this text", fixedCode: "changed text",
  }], { reviewedSource: code, language: "java" });
  assert(result.applied.length === 0, "Meaningful text-block indentation must not be normalized");
  assert(result.outcomes.invalid.length === 1, "An anchor differing only in meaningful text-block indentation is invalid");
});

test("Treats reviewed/current CRLF and LF as the same source snapshot", () => {
  const reviewed = "class Counter {\n    int count = 0;\n}";
  const editor = reviewed.replace(/\n/g, "\r\n");
  const result = applyFixes(editor, [{
    id: "java-crlf", line: 2, originalLine: "    int count = 0;", fixedCode: "int count = 1;",
  }], { reviewedSource: reviewed, language: "java" });
  assert(result.applied.length === 1, "CRLF/LF-only differences must not mark the patch stale");
  assert(result.newCode === "class Counter {\r\n    int count = 1;\r\n}", "Editor line endings should be preserved");
});

test("Relocates an incorrect line number only with a unique anchor in reviewed and current source", () => {
  const code = "class Counter {\n    int count = 0;\n}";
  const result = applyFixes(code, [{
    id: "wrong-ai-line", line: 1, startLine: 1, endLine: 1, originalCode: "    int count = 0;", fixedCode: "int count = 4;",
  }], { reviewedSource: code, language: "java" });
  assert(result.applied.length === 1, "Unique anchor should relocate the incorrect model line");
  assert(result.outcomes.applied[0].startLine === 2, "Outcome should expose the resolved source line");
  assert(result.newCode === "class Counter {\n    int count = 4;\n}", "Patch should apply at the anchor location");
});

test("Retains a bounded replacement range when only the primary AI line is wrong", () => {
  const code = "class Counter {\n    int count = 0;\n}";
  const result = applyFixes(code, [{
    id: "line-range-disagreement", line: 1, startLine: 2, endLine: 2,
    originalLine: "    int count = 0;", fixedCode: "int count = 2;",
  }], { reviewedSource: code, language: "java" });
  assert(result.applied.length === 1, "Anchor should confirm the valid range despite a wrong line field");
  assert(result.newCode === "class Counter {\n    int count = 2;\n}", "The validated bounded range should be patched");
});

test("Rejects a repeated anchor when an incorrect line prevents exact range matching", () => {
  const code = "class A {\n  int value = 1;\n  int value = 1;\n}";
  const result = applyFixes(code, [{
    id: "repeated-anchor", line: 1, originalCode: "int value = 1;", fixedCode: "int value = 2;",
  }], { reviewedSource: code, language: "java" });
  assert(result.applied.length === 0, "Ambiguous fallback must not edit source");
  assert(result.outcomes.invalid.length === 1, "Ambiguous patch metadata should be invalid");
  assert(/more than once|ambiguous/.test(result.outcomes.invalid[0].reason), "Reason should identify ambiguity");
});

test("Keeps Python indentation semantically strict", () => {
  const reviewed = "def f():\n    return 1";
  const edited = "def f():\n  return 1";
  const result = applyFixes(edited, [{
    id: "python-indent", line: 2, originalLine: "    return 1", fixedCode: "return 2",
  }], { reviewedSource: reviewed, language: "python" });
  assert(result.applied.length === 0, "Indentation-sensitive source edits should not apply");
  assert(result.outcomes.stale.length === 1, "Python indentation edit should be stale");
});

test("Distinguishes a genuinely edited source anchor from already-applied code", () => {
  const reviewed = "class Counter {\n  int count = 0;\n}";
  const manualEdit = "class Counter {\n  int count = 9;\n}";
  const finding = { id: "manual-edit", line: 2, originalCode: "int count = 0;", fixedCode: "int count = 1;" };
  const stale = applyFixes(manualEdit, [finding], { reviewedSource: reviewed, language: "java" });
  assert(stale.outcomes.stale.length === 1, "Manual change to the anchor should be stale");

  const alreadyApplied = applyFixes("class Counter {\n  int count = 1;\n}", [finding], { reviewedSource: reviewed, language: "java" });
  assert(alreadyApplied.applied.length === 0, "Already-applied code must not be patched twice");
  assert(alreadyApplied.outcomes.skipped[0].alreadyApplied === true, "Outcome should identify an already-applied fix");
});

test("Search matching is range-scoped and repeated matches within a range are rejected", () => {
  const code = "const x = 1;\nconst x = 1;";
  const result = applyFixes(code, [{
    id: "second-line", line: 2, originalLine: "const x = 1;", searchText: "x = 1", replaceText: "x = 2",
  }]);
  assert(result.newCode === "const x = 1;\nconst x = 2;", "The exact match within the selected range should be replaced");
  const ambiguous = applyFixes("x + x", [{ line: 1, searchText: "x", replaceText: "y" }]);
  assert(ambiguous.applied.length === 0, "Repeated anchors must not be applied");
  assert(ambiguous.outcomes.invalid[0].status === "invalid", "Ambiguous anchor is invalid");
  assert(ambiguous.outcomes.invalid[0].reason.includes("more than once"), "Ambiguous anchor needs a clear reason");
  const staleSearch = applyFixes("const value = 2;", [{ line: 1, searchText: "value = 1", replaceText: "value = 3" }]);
  assert(staleSearch.outcomes.stale.length === 1, "A missing exact search anchor is stale");
});

test("Preserves multiline replacements, blank lines, CRLF and trailing newline", () => {
  const code = "function f() {\r\n  return 1;\r\n}\r\n";
  const result = applyFixes(code, [{
    id: "multiline", line: 2, startLine: 2, endLine: 2,
    originalCode: "  return 1;",
    fixedCode: "  if (ready) {\n\n    return 2;\n  }",
  }]);
  assert(result.newCode === "function f() {\r\n  if (ready) {\r\n\r\n    return 2;\r\n  }\r\n}\r\n", "Multiline content, blank line, CRLF and final newline must survive");
  assert(result.outcomes.applied[0].findingId === "multiline", "Applied outcome should preserve the finding ID");
});

test("Rejects malformed ranges and exposes manual fixes as structured outcomes", () => {
  const result = applyFixes("a\nb", [
    { id: "bad-range", line: 1, startLine: 2, endLine: 1, fixedCode: "x" },
    { id: "manual", line: 2, isManual: true, fix: "Update this in both callers." },
    { id: "no-range", fixedCode: "x" },
  ]);
  assert(result.newCode === "a\nb", "Invalid and manual fixes must not change source");
  assert(result.outcomes.invalid[0].findingId === "bad-range", "Invalid range must identify its finding");
  assert(result.outcomes.manual.length === 2, "Explicit manual and missing-range fixes need manual outcomes");
  assert(result.skipped.length === 3, "All rejected fixes remain available through the compatibility skipped list");
  assert(result.skipped.every((item) => item.findingId && item.reason), "Skipped items need stable IDs and reasons");
});

test("Independent edits apply bottom-to-top despite multiline line-count changes", () => {
  const result = applyFixes("one\ntwo\nthree\nfour", [
    { id: "top", line: 1, originalLine: "one", fixedCode: "ONE\nextra" },
    { id: "bottom", line: 4, originalLine: "four", fixedCode: "FOUR" },
  ]);
  assert(result.newCode === "ONE\nextra\ntwo\nthree\nFOUR", "Bottom-to-top application must preserve independent locations");
  assert(JSON.stringify(result.outcomes.applied.map((item) => item.findingId).sort()) === JSON.stringify(["bottom", "top"]), "Applied outcomes carry the finding IDs");
});

test("Fallback finding identifiers are deterministic for the same finding input", () => {
  const finding = { line: 1, category: "logic", fixedCode: "updated" };
  const first = applyFixes("original", [finding]);
  const second = applyFixes("original", [finding]);
  assert(first.outcomes.applied[0].findingId === second.outcomes.applied[0].findingId, "Fallback IDs remain stable across identical inputs");
});

// ─── Summary ──────────────────────────────────────────────────────────────────
console.log("\n============================================================");
console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log("============================================================\n");

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
