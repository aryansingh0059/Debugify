import express from "express";
import cors from "cors";
import connectDB from "./config/db.js";
import authRouter from "./routes/auth.js";
import reviewRouter from "./routes/review.js";
import syntaxRouter from "./routes/syntax.js";
import { generalLimiter } from "./middleware/rateLimit.js";
import { discoverAvailableModels } from "./services/groqService.js";
import { validateServerConfig } from "./config/env.js";
import { apiErrorHandler, createCorsOptions, securityHeaders } from "./middleware/httpSecurity.js";

const config = validateServerConfig();
const app = express();
const PORT = config.port;
app.disable("x-powered-by");
app.set("trust proxy", config.trustProxyHops);

// Do not accept traffic until configuration is valid and the database is ready.
await connectDB();

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(securityHeaders);
app.use(cors(createCorsOptions()));
app.use(generalLimiter);
app.use("/api/auth", express.json({ limit: config.request.authBodyBytes }));
app.use(express.json({ limit: config.request.jsonBodyBytes }));

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use("/api/auth", authRouter);
app.use("/api/review", reviewRouter);
app.use("/api/validate-syntax", syntaxRouter);

// ─── Root Route ───────────────────────────────────────────────────────────────
app.get("/", (_req, res) => {
  res.json({
    name: "Debugify API",
    version: "1.0.0",
    status: "online",
    endpoints: {
      health: "GET /health",
      auth: "POST /api/auth/login | POST /api/auth/register",
      review: "POST /api/review",
    },
  });
});

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    uptime: `${Math.floor(process.uptime())}s`,
    timestamp: new Date().toISOString(),
    environment: config.nodeEnv,
  });
});

app.use((_req, res) => res.status(404).json({ code: "NOT_FOUND", error: "The requested endpoint does not exist." }));
app.use(apiErrorHandler);

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, async () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  try {
    await discoverAvailableModels();
  } catch {
    console.error("[Groq Startup Discovery Error] Model discovery failed.");
  }
});
