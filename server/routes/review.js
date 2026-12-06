import express from "express";
import { reviewCode } from "../services/groqService.js";
import { reviewLimiter } from "../middleware/rateLimit.js";
import { reviewConcurrency } from "../services/concurrencyGate.js";
import { validateCodeRequest } from "../services/requestPolicy.js";

const router = express.Router();
router.use(reviewLimiter);

const looksLikeCode = (text) => [
  /\b(function|def\s+\w|class\s+\w|if\s*\(|for\s*\(|while\s*\(|return\s|import\s|export\s|const\s|let\s|var\s|void\s|int\s|char\s|bool\s|public\s|private\s|static\s|SELECT\s|INSERT\s|UPDATE\s|DELETE\s|CREATE\s)/i,
  /[{};]\s*$/m, /=>\s*{|=>\s*\w/, /#include\s*</, /\/\/|\/\*|#\s+\w|--\s+\w/,
  /\(\s*\w+\s*\)\s*{/, /\b\w+\s*\([^)]*\)\s*;/, /::\w+|->|\+\+|--/,
].some((pattern) => pattern.test(text));

const safeReviewFailure = (error) => {
  const messages = {
    SERVICE_OVERLOADED: "AI review capacity is temporarily full. Retry shortly.",
    GROQ_AUTHENTICATION_FAILED: "AI provider authentication failed. Check server configuration.",
    GROQ_INVALID_REQUEST: "The AI provider rejected this request. Check model configuration and retry.",
    GROQ_MODEL_UNAVAILABLE: "No configured AI model is currently available. Retry later.",
    GROQ_RETRY_BUDGET_EXHAUSTED: "The review exceeded its time or retry budget. Retry with a smaller snippet.",
    GROQ_RATE_LIMITED: "The AI provider is rate limiting requests. Wait briefly and retry.",
    GROQ_TIMEOUT: "The AI provider timed out. Retry with a smaller snippet.",
    GROQ_NETWORK_ERROR: "Debugify could not reach the AI provider. Check server connectivity and retry.",
    GROQ_RESPONSE_TRUNCATED: "The AI response remained incomplete after bounded recovery. Retry with a smaller snippet.",
    GROQ_INVALID_JSON: "The AI provider returned unreadable output. No review was produced.",
    GROQ_SCHEMA_VALIDATION_FAILED: "The AI response did not satisfy the review contract. No review was produced.",
    GROQ_PROVIDER_ERROR: "The AI provider is experiencing an error. Retry shortly.",
  };
  return messages[error?.code] || "AI service is temporarily unavailable. Please try again later.";
};

router.post("/", async (req, res) => {
  const controller = new AbortController();
  const abortOnDisconnect = () => { if (!res.writableEnded) controller.abort(); };
  req.once("aborted", abortOnDisconnect);
  res.once("close", abortOnDisconnect);
  try {
    const input = validateCodeRequest(req.body, { requireKnownLanguage: true });
    if (!input.ok) return res.status(input.status).json({ code: input.code, error: input.error });
    const { code, language } = input;
    if (code.trim().length < 10) return res.status(400).json({ code: "INVALID_CODE", error: "Please provide at least 10 characters of code to analyze." });
    if (!looksLikeCode(code.trim())) return res.status(400).json({ code: "INVALID_CODE", error: "The submitted text does not appear to be source code. Please paste a code snippet to analyze." });
    const review = await reviewConcurrency.run(() => reviewCode(code, language, { signal: controller.signal }));
    const validResponse = review &&
      typeof review.language === "string" && review.language.trim() &&
      typeof review.summary === "string" && review.summary.trim() &&
      Array.isArray(review.findings) && Array.isArray(review.recommendations) &&
      Number.isFinite(review.healthScore) && review.healthScore >= 0 && review.healthScore <= 100 &&
      Number.isFinite(review.bugsCount) && Number.isFinite(review.warningsCount) &&
      Number.isFinite(review.suggestionsCount) && typeof review.status === "string" &&
      typeof review.timeComplexity === "string" && typeof review.spaceComplexity === "string" &&
      typeof review.reviewedSourceId === "string" && /^[a-f0-9]{64}$/.test(review.reviewedSourceId) &&
      review.complexityAnalysis && typeof review.complexityAnalysis === "object" &&
      typeof review.complexityAnalysis.original?.status === "string";
    if (!validResponse) {
      console.error("[Route Error] Non-canonical review response");
      return res.status(503).json({ code: "REVIEW_UNAVAILABLE", error: "AI service is temporarily unavailable. Please try again later." });
    }
    return res.status(200).json(review);
  } catch (error) {
    if (controller.signal.aborted || error?.code === "REQUEST_CANCELLED" || error?.name === "AbortError") return;
    console.error("[Route Error] /api/review", JSON.stringify({ code: error.code || "INTERNAL_ERROR", status: error.status || 500 }));
    if (error.status === 401 || error.status === 403 || error.isAuthError) {
      return res.status(error.status || 401).json({ code: error.code || "AI_AUTHENTICATION_FAILED", error: "AI service authentication is unavailable. Check server configuration." });
    }
    if (error.status === 503 || error.isServiceUnavailable) {
      return res.status(503).json({ code: error.code || "REVIEW_UNAVAILABLE", error: safeReviewFailure(error) });
    }
    if (error.status === 502) return res.status(502).json({ code: error.code || "GROQ_INVALID_REQUEST", error: safeReviewFailure(error) });
    if (error.status === 400) return res.status(400).json({ code: error.code || "INVALID_REVIEW_REQUEST", error: "Review request is invalid. Check the submitted language and source size." });
    return res.status(500).json({ code: "INTERNAL_ERROR", error: "Analysis failed. Please try again." });
  } finally {
    req.off("aborted", abortOnDisconnect);
    res.off("close", abortOnDisconnect);
  }
});

export default router;
