import { writeFile } from "node:fs/promises";
if (process.env.RUN_LIVE_REVIEW_BENCHMARK !== "1") {
  console.error("Live benchmark disabled. Set RUN_LIVE_REVIEW_BENCHMARK=1 to intentionally call Groq.");
  process.exit(2);
}
// Override retry/token settings before importing the centralized config.
// This bounds the run to five provider attempts and 4,000 tokens per attempt.
process.env.GROQ_MAX_TOTAL_ATTEMPTS = "1";
process.env.GROQ_MAX_ATTEMPTS_PER_MODEL = "1";
process.env.GROQ_MAX_COMPLETION_TOKENS = "4000";
process.env.GROQ_RECOVERY_MAX_TOKENS = "4000";
process.env.GROQ_MAX_TOKEN_RECOVERY_ATTEMPTS = "0";
const { REVIEW_BENCHMARK_CASES } = await import("../benchmarks/review-cases.js");
const { evaluateBenchmarkResponses } = await import("../benchmarks/evaluate.js");
const { reviewCode } = await import("../services/groqService.js");
const limit = Math.max(1, Math.min(5, Number(process.env.REVIEW_BENCHMARK_CASE_LIMIT) || 3));
const selected = REVIEW_BENCHMARK_CASES.slice(0, limit);
const responses = [];
for (const fixture of selected) {
  try {
    // Sequential calls; the cap is five requests and at most 20,000 completion tokens.
    const response = await reviewCode(fixture.code, fixture.language);
    responses.push({ id: fixture.id, response });
  } catch (error) {
    responses.push({ id: fixture.id, error: { code: error.code || "REVIEW_FAILED", message: error.message } });
  }
}
const result = evaluateBenchmarkResponses(selected, responses);
const output = { liveProvider: "Groq", requestLimit: limit, maxCompletionTokensPerRequest: 4000, maximumCompletionTokenBudget: limit * 4000, ...result };
await writeFile(new URL("../benchmarks/latest-live-report.json", import.meta.url), `${JSON.stringify(output, null, 2)}\n`, { flag: "w" });
console.log(JSON.stringify(output, null, 2));
