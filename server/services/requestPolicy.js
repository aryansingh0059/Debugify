import { getServerConfig } from "../config/env.js";

export const REQUEST_LIMITS = Object.freeze(getServerConfig().request);

export const SUPPORTED_REVIEW_LANGUAGES = Object.freeze([
  "javascript", "typescript", "python", "java", "cpp", "c", "sql", "jsx", "tsx",
  "nodejs", "go", "rust", "php", "html", "css", "bash",
]);

const LANGUAGE_ALIASES = new Map([
  ["js", "javascript"], ["node", "nodejs"], ["py", "python"], ["ts", "typescript"],
  ["react", "jsx"], ["javascriptreact", "jsx"], ["typescriptreact", "tsx"], ["c++", "cpp"], ["sh", "bash"], ["golang", "go"],
]);

export const normalizeLanguage = (value) => {
  if (typeof value !== "string") return "";
  const language = value.trim().toLowerCase();
  return LANGUAGE_ALIASES.get(language) || language;
};

export const validateCodeRequest = (body, { allowEmpty = false, requireKnownLanguage = false } = {}) => {
  const value = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const code = value.code;
  const language = normalizeLanguage(value.language);
  if (typeof code !== "string" || (!allowEmpty && code.trim().length === 0)) {
    return { ok: false, status: 400, code: "INVALID_CODE", error: "Code must be a non-empty string." };
  }
  if (code.length > REQUEST_LIMITS.maxCodeChars) {
    return { ok: false, status: 413, code: "CODE_TOO_LARGE", error: `Code exceeds the ${REQUEST_LIMITS.maxCodeChars} character limit.` };
  }
  const lineCount = code.split(/\r\n|\r|\n/).length;
  if (lineCount > REQUEST_LIMITS.maxCodeLines) {
    return { ok: false, status: 413, code: "TOO_MANY_LINES", error: `Code exceeds the ${REQUEST_LIMITS.maxCodeLines} line limit.` };
  }
  if (!language || language.length > 32) {
    return { ok: false, status: 400, code: "INVALID_LANGUAGE", error: "A valid programming language must be specified." };
  }
  if (requireKnownLanguage && !SUPPORTED_REVIEW_LANGUAGES.includes(language)) {
    return { ok: false, status: 400, code: "UNSUPPORTED_LANGUAGE", error: "The selected language is not supported for AI review." };
  }
  return { ok: true, code, language, lineCount };
};

export const validateAuthPayload = (body, mode) => {
  const value = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
  const password = value.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { ok: false, code: "INVALID_CREDENTIALS", error: "Enter a valid email address." };
  }
  if (typeof password !== "string" || password.length < 6 || Buffer.byteLength(password, "utf8") > 72) {
    return { ok: false, code: "INVALID_CREDENTIALS", error: "Password must be at least 6 characters and at most 72 UTF-8 bytes." };
  }
  if (mode === "register") {
    const name = typeof value.name === "string" ? value.name.trim() : "";
    if (!name || name.length > 100) return { ok: false, code: "INVALID_PROFILE", error: "Name is required and must be at most 100 characters." };
    return { ok: true, email, password, name };
  }
  return { ok: true, email, password };
};
