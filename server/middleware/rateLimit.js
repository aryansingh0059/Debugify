import rateLimit from "express-rate-limit";
import { getServerConfig } from "../config/env.js";

export const createEndpointLimiter = ({ windowMs, max, code, error }) => rateLimit({
  windowMs,
  max,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ code, error, message: error }),
});

const limits = getServerConfig().rates;
export const generalLimiter = createEndpointLimiter({
  ...limits.general,
  code: "RATE_LIMITED",
  error: "Too many requests. Please wait before trying again.",
});

export const reviewLimiter = createEndpointLimiter({
  ...limits.review,
  code: "REVIEW_RATE_LIMITED",
  error: "Review request limit reached. Wait briefly before starting another review.",
});

export const syntaxLimiter = createEndpointLimiter({
  ...limits.syntax,
  code: "SYNTAX_RATE_LIMITED",
  error: "Syntax validation request limit reached. Wait briefly before retrying.",
});

export const authLimiter = createEndpointLimiter({
  ...limits.auth,
  code: "AUTH_RATE_LIMITED",
  error: "Authentication request limit reached. Wait before trying again.",
});

export default generalLimiter;
