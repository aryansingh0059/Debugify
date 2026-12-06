import { getServerConfig } from "../config/env.js";
const runtimeConfig = getServerConfig();

export const getTrustedProxyHops = (env = process.env) => {
  const hops = getServerConfig(env).trustProxyHops;
  if (!Number.isInteger(hops) || hops < 0 || hops > 5) throw new Error("TRUST_PROXY_HOPS must be an integer between 0 and 5.");
  return hops;
};

export const getAllowedOrigins = (env = process.env) => {
  const config = getServerConfig(env);
  const origins = [config.clientUrl].filter(Boolean);
  if (config.nodeEnv !== "production") origins.push("http://localhost:5173", "http://localhost:5174");
  return [...new Set(origins)];
};

export const createCorsOptions = (env = process.env) => {
  const allowed = getAllowedOrigins(env);
  return {
    origin(origin, callback) {
      // Origin-less CLI/mobile requests remain supported. Browsers still enforce
      // the explicit origin allowlist for credentialed cross-origin access.
      if (!origin || allowed.includes(origin)) return callback(null, true);
      const error = new Error("Origin is not allowed.");
      error.status = 403;
      error.code = "CORS_ORIGIN_DENIED";
      return callback(error);
    },
    credentials: true,
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600,
  };
};

export const securityHeaders = (req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (runtimeConfig.nodeEnv === "production" && req.secure) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  next();
};

export const apiErrorHandler = (error, _req, res, _next) => {
  const status = error?.status === 413 ? 413 : error?.type === "entity.parse.failed" ? 400 : error?.status === 403 ? 403 : 500;
  const code = status === 413 ? "PAYLOAD_TOO_LARGE"
    : status === 400 ? "INVALID_JSON"
      : status === 403 ? (error.code || "CORS_ORIGIN_DENIED") : "INTERNAL_ERROR";
  if (status === 500) console.error("[HTTP Error]", JSON.stringify({ code, type: error?.type || error?.name || "Error" }));
  res.status(status).json({
    code,
    error: status === 413 ? "Request payload exceeds the configured size limit."
      : status === 400 ? "Request body must contain valid JSON."
        : status === 403 ? "This request origin is not permitted."
          : "Request could not be completed.",
  });
};
