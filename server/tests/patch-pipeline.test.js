import test from "node:test";
import assert from "node:assert/strict";
import { validateAndRepair } from "../services/groqService.js";
import { reviewedSourceIdentity } from "../services/patchContract.js";
import { applyFixes } from "../../client/src/utils/applyFixes.js";

const makeReview = (source, language, findings) => ({
  ...validateAndRepair({
    language,
    summary: "A verified patch candidate was returned.",
    findings,
    recommendations: [],
    timeComplexity: { value: "O(1)", explanation: "Fixed work." },
    spaceComplexity: { value: "O(1)", explanation: "Fixed storage." },
  }, source.split(/\r\n|\r|\n/).length, source, language),
  reviewedSourceId: reviewedSourceIdentity(source),
});

const finding = (source, originalCode, fixedCode, fields = {}) => {
  const line = source.slice(0, source.indexOf(originalCode)).split(/\r\n|\r|\n/).length;
  return {
    id: "finding-a", line, startLine: line, endLine: line + originalCode.split("\n").length - 1,
    originalCode, severity: "medium", category: "logic", issue: "A demonstrated defect.",
    fix: "Replace the defective code with the corrected code.", fixedCode, ...fields,
  };
};

const languageCases = [
  ["javascript", "function f() {\n  return 1;\n}\n", "  return 1;", "return 2;"],
  ["typescript", "function f(): number {\n  return 1;\n}\n", "  return 1;", "return 2;"],
  ["nodejs", "function f() { return 1; }\n", "function f() { return 1; }", "function f() { return 2; }"],
  ["jsx", "const view = <div>old</div>;\n", "const view = <div>old</div>;", "const view = <div>new</div>;"],
  ["react", "const view = (\n  <div>old</div>\n);\n", "  <div>old</div>", "<div>new</div>"],
  ["tsx", "const view = (\n  <div>{value}</div>\n);\n", "  <div>{value}</div>", "<span>{value}</span>"],
  ["python", "def f():\n    return 1\n", "    return 1", "    return 2"],
  ["java", "class A {\n    int f() { return 1; }\n}\n", "    int f() { return 1; }", "int f() { return 2; }"],
  ["c", "int f(void) {\n    return 1;\n}\n", "    return 1;", "return 2;"],
  ["cpp", "int f() {\n    return 1;\n}\n", "    return 1;", "return 2;"],
  ["sql", "SELECT id FROM users WHERE active = 1;\n", "SELECT id FROM users WHERE active = 1;", "SELECT id FROM users WHERE active = TRUE;"],
  ["go", "func f() int {\n\treturn 1\n}\n", "\treturn 1", "return 2"],
  ["rust", "fn f() -> i32 {\n    1\n}\n", "    1", "2"],
  ["php", "<?php\n$value = 1;\n", "$value = 1;", "$value = 2;"],
  ["html", "<main>old</main>\n", "<main>old</main>", "<main>new</main>"],
  ["css", ".box { color: red; }\n", ".box { color: red; }", ".box { color: blue; }"],
  ["bash", "value=old\nprintf '%s' \"$value\"\n", "value=old", "value=new"],
];

test("mocked model patches traverse backend normalization and apply for every supported language", () => {
  for (const [language, source, originalCode, replacementCode] of languageCases) {
    const raw = finding(source, originalCode, replacementCode, { line: 1, startLine: 1, endLine: 1 });
    const review = makeReview(source, language, [raw]);
    const patch = review.findings[0].patch;
    assert.equal(patch.status, "ready", `${language}: ${review.findings[0].patchReason}`);
    assert.equal(patch.originalCode, originalCode);
    assert.equal(patch.findingId, review.findings[0].id);
    assert.equal(patch.reviewedSourceId, review.reviewedSourceId);
    const actualLine = source.slice(0, source.indexOf(originalCode)).split(/\r\n|\r|\n/).length;
    assert.equal(patch.startLine, actualLine, `${language}: backend did not resolve the source range`);
    const applied = applyFixes(source, review.findings, {
      reviewedSource: source, reviewedSourceId: review.reviewedSourceId, language,
    });
    assert.deepEqual(applied.outcomes.applied.map((entry) => entry.findingId), [review.findings[0].id]);
    assert.ok(applied.newCode.includes(replacementCode), `${language}: output did not contain replacement`);
  }
});

test("canonical patch matching handles line ending differences and shifted unique anchors", () => {
  const source = "class A {\r\n    int f() { return 1; }\r\n}\r\n";
  const review = makeReview(source, "java", [finding(source, "    int f() { return 1; }", "int f() { return 2; }")]);
  const editor = `// inserted after review\n${source.replace(/\r\n/g, "\n")}`;
  const result = applyFixes(editor, review.findings, {
    reviewedSource: source, reviewedSourceId: review.reviewedSourceId, language: "java",
  });
  assert.equal(result.outcomes.applied.length, 1);
  assert.match(result.newCode, /int f\(\) \{ return 2; \}/);
});

test("backend emits no automatic button contract for missing or ambiguous source metadata", () => {
  const source = "const x = 1;\nconst x = 1;";
  const ambiguous = makeReview(source, "javascript", [finding(source, "const x = 1;", "const x = 2;")]);
  assert.equal(ambiguous.findings[0].patch, null);
  assert.equal(ambiguous.findings[0].isManual, true);
  assert.match(ambiguous.findings[0].patchReason, /ambiguous/i);

  const malformed = makeReview(source, "javascript", [{
    id: "unanchored", line: 1, severity: "low", category: "logic",
    issue: "A demonstrated defect.", fix: "Change the value.", fixedCode: "const y = 1;",
  }]);
  assert.equal(malformed.findings[0].patch, null);
  assert.equal(malformed.findings[0].isManual, true);
  assert.match(malformed.findings[0].patchReason, /anchor/i);
});

test("multiline replacement is canonicalized and valid patches can partially apply after a genuine edit", () => {
  const source = "function f() {\n  const value = 1;\n  return value;\n}\nconst untouched = 1;\n";
  const review = makeReview(source, "javascript", [
    finding(source, "  const value = 1;\n  return value;", "const value = 2;\nreturn value + 1;", { id: "multi" }),
    finding(source, "const untouched = 1;", "const untouched = 2;", { id: "stale" }),
  ]);
  const current = source.replace("const untouched = 1;", "const untouched = 99;");
  const result = applyFixes(current, review.findings, {
    reviewedSource: source, reviewedSourceId: review.reviewedSourceId, language: "javascript",
  });
  assert.equal(result.outcomes.applied.length, 1);
  assert.equal(result.outcomes.stale.length, 1);
  assert.match(result.newCode, /const value = 2;\n  return value \+ 1;/);
  assert.match(result.newCode, /const untouched = 99;/);
});

test("duplicate anchors do not permit relocation, while an unrelated source change retains a precise stale outcome", () => {
  const source = "const value = 1;\n";
  const review = makeReview(source, "javascript", [finding(source, "const value = 1;", "const value = 2;")]);
  const duplicate = `${source}const value = 1;\n`;
  const ambiguous = applyFixes(duplicate, review.findings, {
    reviewedSource: source, reviewedSourceId: review.reviewedSourceId, language: "javascript",
  });
  assert.equal(ambiguous.outcomes.invalid.length, 1, JSON.stringify(ambiguous.outcomes));

  const edited = applyFixes("const value = 7;\n", review.findings, {
    reviewedSource: source, reviewedSourceId: review.reviewedSourceId, language: "javascript",
  });
  assert.equal(edited.outcomes.stale.length, 1, JSON.stringify(edited.outcomes));
});
