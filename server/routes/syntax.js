import express from "express";
import { checkSyntax } from "../services/syntaxService.js";
import { syntaxLimiter } from "../middleware/rateLimit.js";
import { syntaxConcurrency } from "../services/concurrencyGate.js";
import { validateCodeRequest } from "../services/requestPolicy.js";

const router = express.Router();
router.use(syntaxLimiter);

/** Legacy helper retained for callers that used the previous named export. */
export const validateJavaWithJavac = async (code) => {
  const checked = await checkSyntax(code, "java");
  return {
    valid: checked.valid,
    ...(checked.error ? { error: checked.error } : {}),
    ...(checked.skipped ? { skipped: true, reason: checked.reason } : {}),
    status: checked.status,
    diagnostics: checked.diagnostics,
  };
};

router.post("/", async (req, res) => {
  const input = validateCodeRequest(req.body);
  if (!input.ok) return res.status(input.status).json({
    code: input.code,
    status: "error",
    valid: false,
    error: input.error,
    diagnostics: [],
  });
  const controller = new AbortController();
  const abortOnDisconnect = () => { if (!res.writableEnded) controller.abort(); };
  req.once("aborted", abortOnDisconnect);
  res.once("close", abortOnDisconnect);
  try {
    const checked = await syntaxConcurrency.run(() => checkSyntax(input.code, input.language, { signal: controller.signal }));
    return res.status(200).json({
      ...checked,
      valid: checked.status === "valid",
      error: checked.error || null,
      ...(checked.reason ? { reason: checked.reason } : {}),
    });
  } catch (error) {
    if (controller.signal.aborted || error?.code === "REQUEST_CANCELLED" || error?.name === "AbortError") return;
    const overloaded = error?.code === "SERVICE_OVERLOADED";
    return res.status(overloaded ? 503 : 500).json({
      code: overloaded ? "SERVICE_OVERLOADED" : "SYNTAX_VALIDATION_ERROR",
      status: "error",
      valid: false,
      error: overloaded ? error.message : "Syntax validation failed unexpectedly.",
      diagnostics: [],
    });
  } finally {
    req.off("aborted", abortOnDisconnect);
    res.off("close", abortOnDisconnect);
  }
});

export default router;
