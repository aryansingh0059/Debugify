import "dotenv/config";

export class ConfigurationError extends Error {
  constructor(problems) {
    super(`Server configuration is invalid:\n- ${problems.join("\n- ")}`);
    this.name = "ConfigurationError";
    this.problems = problems;
  }
}

const SPECS = {
  PORT: [5000, 1, 65535],
  JSON_BODY_LIMIT_BYTES: [1_000_000, 64_000, 2_000_000],
  AUTH_BODY_LIMIT_BYTES: [16_384, 2_048, 65_536],
  MAX_CODE_CHARS: [120_000, 1_000, 500_000],
  MAX_CODE_LINES: [1_000, 10, 10_000],
  GENERAL_RATE_WINDOW_MS: [900_000, 1_000, 86_400_000],
  GENERAL_RATE_MAX: [120, 1, 10_000],
  REVIEW_RATE_WINDOW_MS: [900_000, 1_000, 86_400_000],
  REVIEW_RATE_MAX: [20, 1, 1_000],
  SYNTAX_RATE_WINDOW_MS: [900_000, 1_000, 86_400_000],
  SYNTAX_RATE_MAX: [60, 1, 5_000],
  AUTH_RATE_WINDOW_MS: [900_000, 1_000, 86_400_000],
  AUTH_RATE_MAX: [10, 1, 500],
  REVIEW_MAX_CONCURRENT: [3, 1, 20],
  SYNTAX_MAX_CONCURRENT: [4, 1, 32],
  SYNTAX_TIMEOUT_MS: [5_000, 100, 30_000],
  SYNTAX_MAX_OUTPUT_BYTES: [65_536, 1_024, 1_048_576],
  GROQ_REQUEST_TIMEOUT_MS: [25_000, 1_000, 120_000],
  GROQ_MAX_ATTEMPTS_PER_MODEL: [2, 1, 5],
  GROQ_MAX_TOTAL_ATTEMPTS: [6, 1, 15],
  GROQ_REVIEW_TIME_BUDGET_MS: [70_000, 1_000, 180_000],
  GROQ_MAX_COMPLETION_TOKENS: [4_000, 256, 16_000],
  GROQ_RECOVERY_MAX_TOKENS: [6_000, 256, 24_000],
  GROQ_MAX_TOKEN_RECOVERY_ATTEMPTS: [1, 0, 2],
  GROQ_RETRY_BACKOFF_BASE_MS: [250, 25, 5_000],
  GROQ_RETRY_BACKOFF_MAX_MS: [4_000, 100, 15_000],
};
export const SERVER_ENVIRONMENT_VARIABLES = Object.freeze([
  "NODE_ENV", "PORT", "MONGODB_URI", "MONGO_URI", "JWT_SECRET", "CLIENT_URL", "TRUST_PROXY_HOPS",
  "GROQ_API_KEY", "GROQ_MODELS", ...Object.keys(SPECS),
]);

const safeInteger = (env, key) => {
  const [fallback, min, max] = SPECS[key];
  const value = env[key];
  if (value === undefined || value === "") return fallback;
  if (!/^\d+$/.test(String(value))) return fallback;
  return Math.min(max, Math.max(min, Number(value)));
};

export const getServerConfig = (env = process.env) => {
  const number = (key) => safeInteger(env, key);
  const groqModels = String(env.GROQ_MODELS || "openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.6-27b")
    .split(",").map((model) => model.trim()).filter(Boolean);
  return Object.freeze({
    nodeEnv: env.NODE_ENV || "development",
    port: number("PORT"),
    mongoUri: env.MONGODB_URI || env.MONGO_URI || "",
    jwtSecret: env.JWT_SECRET || "",
    clientUrl: env.CLIENT_URL || "",
    trustProxyHops: env.TRUST_PROXY_HOPS === undefined || env.TRUST_PROXY_HOPS === "" ? 0 : Number(env.TRUST_PROXY_HOPS),
    groq: Object.freeze({
      apiKey: env.GROQ_API_KEY || "",
      models: Object.freeze(groqModels),
      retry: Object.freeze({
        requestTimeoutMs: number("GROQ_REQUEST_TIMEOUT_MS"),
        maxAttemptsPerModel: number("GROQ_MAX_ATTEMPTS_PER_MODEL"),
        maxTotalAttempts: number("GROQ_MAX_TOTAL_ATTEMPTS"),
        totalBudgetMs: number("GROQ_REVIEW_TIME_BUDGET_MS"),
        maxCompletionTokens: number("GROQ_MAX_COMPLETION_TOKENS"),
        recoveryMaxTokens: number("GROQ_RECOVERY_MAX_TOKENS"),
        maxRecoveryAttempts: number("GROQ_MAX_TOKEN_RECOVERY_ATTEMPTS"),
        backoffBaseMs: number("GROQ_RETRY_BACKOFF_BASE_MS"),
        backoffMaxMs: number("GROQ_RETRY_BACKOFF_MAX_MS"),
      }),
    }),
    request: Object.freeze({
      jsonBodyBytes: number("JSON_BODY_LIMIT_BYTES"),
      authBodyBytes: number("AUTH_BODY_LIMIT_BYTES"),
      maxCodeChars: number("MAX_CODE_CHARS"),
      maxCodeLines: number("MAX_CODE_LINES"),
    }),
    rates: Object.freeze({
      general: { windowMs: number("GENERAL_RATE_WINDOW_MS"), max: number("GENERAL_RATE_MAX") },
      review: { windowMs: number("REVIEW_RATE_WINDOW_MS"), max: number("REVIEW_RATE_MAX") },
      syntax: { windowMs: number("SYNTAX_RATE_WINDOW_MS"), max: number("SYNTAX_RATE_MAX") },
      auth: { windowMs: number("AUTH_RATE_WINDOW_MS"), max: number("AUTH_RATE_MAX") },
    }),
    concurrency: Object.freeze({ reviews: number("REVIEW_MAX_CONCURRENT"), syntax: number("SYNTAX_MAX_CONCURRENT") }),
    syntax: Object.freeze({ timeoutMs: number("SYNTAX_TIMEOUT_MS"), outputLimitBytes: number("SYNTAX_MAX_OUTPUT_BYTES") }),
  });
};

export const validateServerConfig = (env = process.env) => {
  const config = getServerConfig(env);
  const problems = [];
  const required = (key, value) => { if (!value || /^(your_|replace_|change_me|placeholder)/i.test(value)) problems.push(`${key} is required; set a real value in server/.env.`); };
  required("GROQ_API_KEY", config.groq.apiKey);
  if (config.groq.apiKey && config.groq.apiKey.length < 20) problems.push("GROQ_API_KEY appears too short; set the provider key from the Groq console.");
  required("MONGODB_URI (or legacy MONGO_URI)", config.mongoUri);
  required("JWT_SECRET", config.jwtSecret);

  if (config.mongoUri && !/^mongodb(?:\+srv)?:\/\//i.test(config.mongoUri)) problems.push("MONGODB_URI must use mongodb:// or mongodb+srv://.");
  if (/username:password@|cluster\.example\.mongodb\.net/i.test(config.mongoUri)) problems.push("MONGODB_URI still contains the sample connection-string placeholder; replace it with your database URI.");
  if (config.jwtSecret && (config.jwtSecret.length < 32 || new Set(config.jwtSecret).size < 12 || config.jwtSecret.trim() !== config.jwtSecret)) {
    problems.push("JWT_SECRET must be at least 32 characters, contain at least 12 distinct characters, and have no leading/trailing whitespace.");
  }
  if (env.MONGODB_URI && env.MONGO_URI && env.MONGODB_URI !== env.MONGO_URI) problems.push("Set only MONGODB_URI; it conflicts with the legacy MONGO_URI alias.");
  if (!config.groq.models.length || (env.GROQ_MODELS && env.GROQ_MODELS.split(",").some((entry) => !entry.trim()))) {
    problems.push("GROQ_MODELS must be a comma-separated list of non-empty model IDs.");
  }
  if (!Number.isInteger(config.trustProxyHops) || config.trustProxyHops < 0 || config.trustProxyHops > 5 || !/^\d+$/.test(String(env.TRUST_PROXY_HOPS ?? "0"))) {
    problems.push("TRUST_PROXY_HOPS must be an integer from 0 to 5; use the exact trusted proxy hop count.");
  }
  if (config.nodeEnv !== "development" && config.nodeEnv !== "test" && config.nodeEnv !== "production") problems.push("NODE_ENV must be development, test, or production.");
  if (config.nodeEnv === "production" && !config.clientUrl) problems.push("CLIENT_URL is required in production for the CORS allowlist.");
  if (config.clientUrl) {
    try {
      const url = new URL(config.clientUrl);
      if (!["http:", "https:"].includes(url.protocol) || url.origin !== config.clientUrl.replace(/\/$/, "")) throw new Error();
    } catch { problems.push("CLIENT_URL must be a single http(s) origin without a path."); }
  }

  for (const [key, [fallback, min, max]] of Object.entries(SPECS)) {
    const value = env[key];
    if (value === undefined || value === "") continue;
    if (!/^\d+$/.test(String(value))) problems.push(`${key} must be an integer (${min}–${max}); default is ${fallback}.`);
    else if (Number(value) < min || Number(value) > max) problems.push(`${key} must be between ${min} and ${max}; default is ${fallback}.`);
  }
  if (problems.length) throw new ConfigurationError(problems);
  return config;
};
