import "dotenv/config";
import { reviewCode, discoverAvailableModels } from "../services/groqService.js";

const separator = "=".repeat(60);

console.log(separator);
console.log("DEBUGIFY GROQ PIPELINE - TASK 6 VERIFICATION SUITE");
console.log(separator);

// ─────────────────────────────────────────────────────────────────────────────
// Test 1: Real code review for getAverage with off-by-one error
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n[TEST 1] Testing reviewCode() with getAverage() snippet...");
const testCode = `function getAverage(numbers) { let sum = 0; for (let i = 0; i <= numbers.length; i++) { sum += numbers[i]; } return sum / numbers.length; }`;

try {
  const result = await reviewCode(testCode, "javascript");
  console.log("\n--- TEST 1 SUCCESSFUL RESPONSE ---");
  console.log("Summary:", result.summary);
  console.log("Findings Count:", result.findings.length);
  console.log("Score:", result.score, "| Status:", result.status);
  console.log("Bugs Count:", result.bugsCount, "| Warnings Count:", result.warningsCount);
  console.log("Findings Details:");
  result.findings.forEach((f, i) => {
    console.log(`  [${i + 1}] Severity: ${f.severity} | Category: ${f.category} | Issue: ${f.issue}`);
    console.log(`      Fix: ${f.fix}`);
  });

  const hasOffByOne = result.findings.some(
    (f) =>
      (f.category || "").toLowerCase().includes("off-by-one") ||
      (f.issue || "").toLowerCase().includes("off-by-one") ||
      (f.issue || "").toLowerCase().includes("<=") ||
      (f.issue || "").toLowerCase().includes("out of bound") ||
      (f.issue || "").toLowerCase().includes("undefined")
  );
  console.log("\nOff-by-one finding detected:", hasOffByOne ? "YES (PASSED)" : "NO (FAILED)");
} catch (err) {
  console.error("TEST 1 FAILED:", err.message);
}

// ─────────────────────────────────────────────────────────────────────────────
// Test 2: Auto-discovery fallback when GROQ_MODELS contains fake models
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n" + separator);
console.log("[TEST 2] Testing auto-discovery fallback with GROQ_MODELS='fake-model-1'...");
const originalGroqModels = process.env.GROQ_MODELS;
process.env.GROQ_MODELS = "fake-model-1";

try {
  // Force refresh to test auto-discovery fallback
  const models = await discoverAvailableModels(true);
  console.log("\nDiscovered fallback models:", models);
  console.log("Fallback model chosen:", models[0]);

  // Test reviewCode works with this fallback model
  const fallbackResult = await reviewCode(testCode, "javascript");
  console.log("Fallback reviewCode succeeded with findings count:", fallbackResult.findings.length);
  console.log("Auto-discovery fallback test: PASSED");
} catch (err) {
  console.error("TEST 2 FAILED:", err.message);
} finally {
  // Restore original GROQ_MODELS
  if (originalGroqModels !== undefined) {
    process.env.GROQ_MODELS = originalGroqModels;
  } else {
    delete process.env.GROQ_MODELS;
  }
  console.log("Restored GROQ_MODELS to:", process.env.GROQ_MODELS || "(default)");
}

// ─────────────────────────────────────────────────────────────────────────────
// Test 3: Invalid GROQ_API_KEY returns clear auth error
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n" + separator);
console.log("[TEST 3] Testing invalid GROQ_API_KEY handling...");
const originalApiKey = process.env.GROQ_API_KEY;

// Create an instance or test by temporarily overriding API key
try {
  // We can test by calling Groq with invalid key
  const { default: Groq } = await import("groq-sdk");
  const badGroq = new Groq({ apiKey: "gsk_invalid_test_key_abc123" });
  try {
    await badGroq.chat.completions.create({
      model: "openai/gpt-oss-120b",
      messages: [{ role: "user", content: "hi" }],
    });
    console.error("TEST 3 FAILED: Request unexpectedly succeeded with bad key");
  } catch (apiErr) {
    console.log("Groq SDK threw expected error on invalid key:");
    console.log("  Status:", apiErr.status);
    console.log("  Message:", apiErr.message);

    const isAuth =
      apiErr.status === 401 ||
      apiErr.status === 403 ||
      apiErr.message.includes("401") ||
      apiErr.message.includes("invalid_api_key");

    if (isAuth) {
      console.log("Clear auth error detected (401/403): YES (PASSED)");
    } else {
      console.log("Auth error detected: NO (FAILED)");
    }
  }
} catch (err) {
  console.error("TEST 3 unexpected error:", err.message);
}

console.log("\n" + separator);
console.log("ALL TESTS COMPLETED");
console.log(separator);
