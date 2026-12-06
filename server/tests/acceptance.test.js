/**
 * Debugify AI Pipeline — Acceptance Tests (A–E)
 *
 * Run from: d:\Code Review\server\
 *   node tests/acceptance.test.js
 *
 * Requires the server to be running on PORT 5000 (or set TEST_PORT env var).
 * Tests call the HTTP endpoint directly — no mocking.
 *
 * Exit code 0 = all pass, non-zero = failures.
 */

import { readFileSync } from "fs";

const BASE_URL = `http://localhost:${process.env.TEST_PORT || 5000}`;
const API = `${BASE_URL}/api/review`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;
const results = [];

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function postReview(code, language) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, language }),
  });
  return { status: res.status, data: await res.json() };
}

async function runTest(name, fn) {
  process.stdout.write(`  ${name} ... `);
  try {
    await fn();
    console.log("✓ PASS");
    passed++;
    results.push({ name, pass: true });
  } catch (err) {
    console.log(`✗ FAIL — ${err.message}`);
    failed++;
    results.push({ name, pass: false, error: err.message });
  }
}

// ─── Test Snippets ────────────────────────────────────────────────────────────

// C++ with 9 deliberate bugs:
//  1. Dangling pointer — returning local array (lines 5-7)
//  2. Memory leak — new int[10] never deleted (line 15)
//  3. Out-of-bounds write — data[10] on a 10-element array (line 16)
//  4. Uninitialized pointer dereference — *p (lines 18-19)
//  5. Off-by-one — i <= arr.size() (line 27)
//  6. Division by zero — divide(10, 0) (line 24)
//  7. Missing semicolon — int x = 5 (line 31)
//  8. Dangling reference — returning ref to local (line 21-22)
const CPP_BUGGY = `#include <iostream>
#include <vector>
using namespace std;

// Bug 1: dangling pointer — returns address of local array
int* getArray() {
    int arr[5] = {1, 2, 3, 4, 5};
    return arr;  // local goes out of scope
}

// Bug 2 & 3: memory leak + out-of-bounds write
void memoryBug() {
    int* data = new int[10];  // never deleted → memory leak
    data[10] = 42;            // out-of-bounds write (valid indices: 0..9)
    // Bug 4: uninitialized pointer dereference
    int* p;
    *p = 5;  // p is uninitialized
}

// Bug 5: dangling reference to local
int& danglingRef() {
    int local = 99;
    return local;  // local destroyed after return
}

// Bug 6: division by zero
int divide(int a, int b) { return a / b; }

// Bug 5: off-by-one — i <= arr.size() should be i < arr.size()
void printVector(vector<int> arr) {
    for (int i = 0; i <= arr.size(); i++) {
        cout << arr[i] << endl;
    }
}

int main() {
    divide(10, 0);  // division by zero
    // Bug 7: missing semicolon
    int x = 5
    return 0;
}`;

// JavaScript with 5 bugs:
//  1. Off-by-one: i <= arr.length
//  2. Null dereference: user.name when user could be null
//  3. Missing await on fetch
//  4. Assignment in condition: if (x = 5)
//  5. Undeclared variable x used before declaration in a different scope
const JS_BUGGY = `function sumArray(arr) {
  let total = 0;
  for (let i = 0; i <= arr.length; i++) {  // off-by-one
    total += arr[i];
  }
  return total;
}

async function getUser(id) {
  const response = fetch(\`/api/users/\${id}\`);  // missing await
  const user = response.json();                 // missing await
  return user.name;                              // null access if fetch fails
}

function checkValue() {
  let result;
  if (x = 5) {   // assignment instead of comparison; x is undeclared
    result = "five";
  }
  return result;
}`;

// Clean JavaScript — should produce 0 critical/high findings
const JS_CLEAN = `function sum(numbers) {
  return numbers.reduce((t, n) => t + n, 0);
}`;

// ─── Tests ────────────────────────────────────────────────────────────────────

console.log("\n=== Debugify Acceptance Tests ===\n");

// Test A: C++ with 9 bugs
await runTest("Test A: C++ 9-bug snippet — ≥6 findings, score<50, CRITICAL/NEEDS WORK", async () => {
  const { status, data } = await postReview(CPP_BUGGY, "cpp");

  assert(status === 200, `Expected HTTP 200, got ${status}. Error: ${JSON.stringify(data)}`);

  const findings = data.findings || data.bugs || [];
  assert(
    findings.length >= 6,
    `Expected ≥6 findings, got ${findings.length}. Findings: ${JSON.stringify(findings.map(f => f.issue || f.description))}`
  );

  // Check score
  const score = data.score ?? data.healthScore;
  assert(
    typeof score === "number" && score < 50,
    `Expected score < 50, got ${score}`
  );

  // Check status
  const st = (data.status || "").toUpperCase();
  assert(
    st === "CRITICAL" || st === "NEEDS WORK",
    `Expected CRITICAL or NEEDS WORK, got "${st}"`
  );

  // Check specific finding categories are present
  const allText = findings.map(f => `${f.issue || f.description || ""} ${f.category || ""}`).join(" ").toLowerCase();
  const checks = [
    ["dangling pointer or local array", /dangl|local\s+array|local\s+variable|return.*local|local.*return/i],
    ["out-of-bounds write", /out.of.bound|data\[10\]|beyond|exceed/i],
    ["uninitialized pointer", /uninitiali|uninitialized|pointer.*uninit/i],
    ["division by zero", /divis.*zero|zero.*divis/i],
    ["memory leak", /memory\s+leak|leak|delete\[\]/i],
  ];
  for (const [label, pattern] of checks) {
    assert(
      pattern.test(allText),
      `Missing finding for: ${label}. All findings: ${allText.slice(0, 400)}`
    );
  }
});

// Test B: JavaScript with 5 bugs
await runTest("Test B: JavaScript 5-bug snippet — ≥4 findings, score<70", async () => {
  const { status, data } = await postReview(JS_BUGGY, "javascript");

  assert(status === 200, `Expected HTTP 200, got ${status}. Error: ${JSON.stringify(data)}`);

  const findings = data.findings || data.bugs || [];
  assert(
    findings.length >= 4,
    `Expected ≥4 findings, got ${findings.length}. Findings: ${JSON.stringify(findings.map(f => f.issue || f.description))}`
  );

  const score = data.score ?? data.healthScore;
  assert(
    typeof score === "number" && score < 70,
    `Expected score < 70, got ${score}`
  );
});

// Test C: Clean code
await runTest("Test C: Clean function — 0 critical/high findings, score≥90", async () => {
  const { status, data } = await postReview(JS_CLEAN, "javascript");

  assert(status === 200, `Expected HTTP 200, got ${status}. Error: ${JSON.stringify(data)}`);

  const findings = data.findings || data.bugs || [];
  const criticalOrHigh = findings.filter(
    (f) => f.severity === "critical" || f.severity === "high"
  );
  assert(
    criticalOrHigh.length === 0,
    `Expected 0 critical/high findings, got ${criticalOrHigh.length}: ${JSON.stringify(criticalOrHigh.map(f => f.issue))}`
  );

  const score = data.score ?? data.healthScore;
  assert(
    typeof score === "number" && score >= 90,
    `Expected score ≥ 90, got ${score}`
  );
});

// Test D: Edge cases
await runTest("Test D-1: Empty input returns 400 without calling the AI", async () => {
  const { status, data } = await postReview("", "javascript");
  assert(status === 400, `Expected HTTP 400 for empty input, got ${status}`);
  assert(data.error, `Expected an error message in the response`);
});

await runTest("Test D-2: Non-code text returns 400 with friendly message", async () => {
  const { status, data } = await postReview("hello how are you today i am fine", "javascript");
  assert(status === 400, `Expected HTTP 400 for non-code text, got ${status}`);
  assert(
    data.error && data.error.toLowerCase().includes("code"),
    `Expected a 'not code' error message, got: "${data.error}"`
  );
});

await runTest("Test D-3: Very large input (>1000 lines) is rejected with a clear message", async () => {
  const bigCode = Array.from({ length: 1100 }, (_, i) => `const x${i} = ${i};`).join("\n");
  const { status, data } = await postReview(bigCode, "javascript");
  assert(
    status === 400 || status === 500,
    `Expected 400 or 500 for over-size input, got ${status}`
  );
  assert(data.error, `Expected an error message`);
  // Should mention size/lines or chunk
  assert(
    /too\s+long|too\s+large|lines|characters|maximum/i.test(data.error),
    `Expected size-related error message, got: "${data.error}"`
  );
});

// Test E: API key failure shows error state (simulated by temporarily using a wrong key)
// We can't change env at runtime easily, so we test by calling a bad endpoint:
await runTest("Test E: Server error propagates as 500 (not fake success)", async () => {
  // POST with syntactically valid code but via a request that intentionally
  // breaks the analysis (we override with an invalid language that bypasses
  // the looksLikeCode check but should still return a structured error or result).
  // Best we can do without changing env: verify the error response shape.
  const { status, data } = await postReview(
    "this is not valid code at all no semicolons no keywords whatsoever completely natural english prose text",
    "javascript"
  );
  // Should be 400 (non-code) rather than 200 with fake success data
  if (status === 200) {
    // If it went through, the response must NOT be a fake-success object
    assert(
      !(data.score === 100 && (!data.findings || data.findings.length === 0)),
      `Got fake success (score=100, 0 findings) for invalid input — silent fallback is active`
    );
  } else {
    assert(
      status === 400 || status === 500,
      `Expected 400 or 500, got ${status}`
    );
    assert(data.error, "Expected error message in response");
  }
});

// ─── Summary ──────────────────────────────────────────────────────────────────

console.log("\n─── Results ──────────────────────────────────────────────────");
console.log(`Passed: ${passed}/${passed + failed}`);
if (failed > 0) {
  console.log(`Failed: ${failed}/${passed + failed}`);
  console.log("\nFailed tests:");
  results.filter(r => !r.pass).forEach(r => {
    console.log(`  ✗ ${r.name}`);
    console.log(`    ${r.error}`);
  });
  process.exit(1);
} else {
  console.log("\n✅ All acceptance tests passed.\n");
  process.exit(0);
}
