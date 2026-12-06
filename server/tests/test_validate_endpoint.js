// Using global fetch available in Node.js 18+
const API_BASE = "http://localhost:5000";

async function testEndpoint() {
  console.log("\n=== Testing POST /api/validate-syntax via HTTP ===\n");

  // 1. JS Good
  const r1 = await fetch(`${API_BASE}/api/validate-syntax`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "function add(a, b) { return a + b; }", language: "javascript" }),
  });
  const d1 = await r1.json();
  console.log("1. JS Valid:", d1.valid === true ? "PASS" : "FAIL", d1);

  // 2. JS Bad
  const r2 = await fetch(`${API_BASE}/api/validate-syntax`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "function add(a, b) { return ; = 5; }", language: "javascript" }),
  });
  const d2 = await r2.json();
  console.log("2. JS Bad:", d2.valid === false ? "PASS" : "FAIL", d2.error?.slice(0, 80));

  // 3. TS Good
  const r3 = await fetch(`${API_BASE}/api/validate-syntax`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "let x: number = 42;", language: "typescript" }),
  });
  const d3 = await r3.json();
  console.log("3. TS Valid:", d3.valid === true ? "PASS" : "FAIL", d3);

  // 4. TS Bad
  const r4 = await fetch(`${API_BASE}/api/validate-syntax`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "let x: number = ;", language: "typescript" }),
  });
  const d4 = await r4.json();
  console.log("4. TS Bad:", d4.valid === false ? "PASS" : "FAIL", d4.error);

  // 5. Python Good
  const r5 = await fetch(`${API_BASE}/api/validate-syntax`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "def foo():\n    return 1\n", language: "python" }),
  });
  const d5 = await r5.json();
  console.log("5. Python Valid:", d5.valid === true ? "PASS" : "FAIL", d5);

  // 6. Python Bad
  const r6 = await fetch(`${API_BASE}/api/validate-syntax`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "def foo(\n    return 1\n", language: "python" }),
  });
  const d6 = await r6.json();
  console.log("6. Python Bad:", d6.valid === false ? "PASS" : "FAIL", d6.error?.slice(0, 80));

  // 7. C++ Good
  const r7 = await fetch(`${API_BASE}/api/validate-syntax`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "#include <iostream>\nint main() { return 0; }", language: "cpp" }),
  });
  const d7 = await r7.json();
  console.log("7. C++ Valid:", d7.valid === true ? "PASS" : "FAIL", d7);

  // 8. C++ Bad
  const r8 = await fetch(`${API_BASE}/api/validate-syntax`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "#include <iostream>\nint main() { return = 0; }", language: "cpp" }),
  });
  const d8 = await r8.json();
  console.log("8. C++ Bad:", d8.valid === false ? "PASS" : "FAIL", d8.error?.slice(0, 80));

  console.log("\n=== End of HTTP Validation Endpoint Tests ===\n");
}

testEndpoint().catch(console.error);
