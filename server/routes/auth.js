import express from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { authLimiter } from "../middleware/rateLimit.js";
import { validateAuthPayload } from "../services/requestPolicy.js";
import { getServerConfig } from "../config/env.js";

const router = express.Router();
const JWT_ALGORITHM = "HS256";

const getJwtSecret = () => {
  const secret = getServerConfig().jwtSecret;
  if (typeof secret !== "string" || secret.length < 32 || new Set(secret).size < 12 || secret.trim() !== secret || /your[_ -]?jwt|change[_ -]?me|placeholder/i.test(secret)) {
    const error = new Error("Authentication is not configured securely.");
    error.code = "AUTH_NOT_CONFIGURED";
    error.status = 503;
    throw error;
  }
  return secret;
};

const generateToken = (id) => jwt.sign({ id: String(id) }, getJwtSecret(), {
  algorithm: JWT_ALGORITHM,
  expiresIn: "30d",
});

const authError = (res, status, code, message) => res.status(status).json({ code, message, error: message });
const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  mobile: user.mobile,
  location: user.location,
  avatar: user.avatar,
  plan: user.plan,
});

router.post("/register", authLimiter, async (req, res) => {
  const input = validateAuthPayload(req.body, "register");
  if (!input.ok) return authError(res, 400, input.code, input.error);
  try {
    // Validate configuration before writing a user, avoiding an account that
    // cannot receive its initial authentication token.
    getJwtSecret();
    if (await User.findOne({ email: input.email })) return authError(res, 400, "ACCOUNT_EXISTS", "User already exists");
    const user = await User.create({ name: input.name, email: input.email, password: input.password });
    return res.status(201).json({ ...publicUser(user), token: generateToken(user._id) });
  } catch (error) {
    if (error?.code === 11000) return authError(res, 400, "ACCOUNT_EXISTS", "User already exists");
    if (error?.code === "AUTH_NOT_CONFIGURED") return authError(res, 503, error.code, error.message);
    console.error("[Auth Register Error]", JSON.stringify({ name: error?.name || "Error", code: error?.code || "DB_ERROR" }));
    return authError(res, 500, "AUTH_REQUEST_FAILED", "Registration could not be completed. Please try again.");
  }
});

router.post("/login", authLimiter, async (req, res) => {
  const input = validateAuthPayload(req.body, "login");
  if (!input.ok) return authError(res, 400, input.code, input.error);
  try {
    const secret = getJwtSecret();
    const user = await User.findOne({ email: input.email }).select("+password");
    if (!user || !(await user.matchPassword(input.password))) return authError(res, 401, "INVALID_CREDENTIALS", "Invalid email or password.");
    return res.json({ ...publicUser(user), token: jwt.sign({ id: String(user._id) }, secret, { algorithm: JWT_ALGORITHM, expiresIn: "30d" }) });
  } catch (error) {
    if (error?.code === "AUTH_NOT_CONFIGURED") return authError(res, 503, error.code, error.message);
    console.error("[Auth Login Error]", JSON.stringify({ name: error?.name || "Error", code: error?.code || "DB_ERROR" }));
    return authError(res, 500, "AUTH_REQUEST_FAILED", "Sign-in could not be completed. Please try again.");
  }
});

router.get("/me", async (req, res) => {
  const header = req.get("authorization") || "";
  const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
  if (!match) return authError(res, 401, "UNAUTHORIZED", "Not authorized. Sign in again.");
  try {
    const decoded = jwt.verify(match[1], getJwtSecret(), { algorithms: [JWT_ALGORITHM] });
    if (!decoded || typeof decoded.id !== "string" || !decoded.id) return authError(res, 401, "UNAUTHORIZED", "Not authorized. Sign in again.");
    const user = await User.findById(decoded.id).select("-password");
    if (!user) return authError(res, 401, "UNAUTHORIZED", "Not authorized. Sign in again.");
    const userData = {
      id: user._id.toString(), _id: user._id.toString(), name: user.name, email: user.email,
      mobile: user.mobile || "", location: user.location || "", avatar: user.avatar || "", plan: user.plan || "Free Developer",
    };
    return res.status(200).json({ success: true, user: userData, ...userData });
  } catch (error) {
    if (error?.code === "AUTH_NOT_CONFIGURED") return authError(res, 503, error.code, error.message);
    return authError(res, 401, "UNAUTHORIZED", "Not authorized. Token is invalid or expired.");
  }
});

export default router;
