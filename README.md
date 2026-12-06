# Debugify

**AI-assisted code review with source-verified fixes.** Debugify reviews snippets for defects and security risks, explains complexity, and helps apply proposed fixes through a validated, undoable workflow.

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Groq](https://img.shields.io/badge/AI-Groq-F55036)](https://groq.com/)

| Project link | Status |
| --- | --- |
| **Repository** | [github.com/aryansingh0059/Debugify](https://github.com/aryansingh0059/Debugify) |
| **Live demo** | [debugify-six.vercel.app](https://debugify-six.vercel.app/) (the URL listed in the repository's GitHub About settings; live page content was not independently verified). |
| **Author** | [Aryan Singh](https://github.com/aryansingh0059) |

## Contents

- [Overview](#overview)
- [Features](#features)
- [Technology](#technology)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Supported languages](#supported-languages)
- [Project structure](#project-structure)
- [Installation and configuration](#installation-and-configuration)
- [API reference](#api-reference)
- [Security and reliability](#security-and-reliability)
- [Tests and benchmarks](#tests-and-benchmarks)
- [Production deployment](#production-deployment)
- [Limitations](#limitations)
- [Future enhancements](#future-enhancements)

## Overview

### The problem

Reviewing code takes time, and defects can be hard to spot when changes are small, unfamiliar, or span multiple concerns. A useful review also needs to explain evidence and impact, distinguish confirmed defects from contextual risks, and avoid applying a suggested edit to source that has since changed.

### The solution

Debugify combines Groq-hosted language models with strict backend response validation, deterministic metrics, language-specific syntax checks, and source-anchored patch handling. Its React workspace presents findings beside a Monaco editor and offers individual and bulk fixes with syntax comparison, rollback, undo, and re-review.

Debugify sends source code to the configured Groq service for analysis. It does **not** execute submitted programs. AI findings and complexity estimates are advisory and may be incomplete.

### Objectives

- Surface evidence-based logical, runtime, syntax, security, and performance findings.
- Explain original and, when justified, corrected time and auxiliary-space complexity.
- Keep scoring deterministic and server-controlled.
- Make suggested edits traceable to the exact reviewed source and safe to reject when stale or ambiguous.
- Keep review, cancellation, validation, and retry states understandable to the user.

## Features

- AI-assisted review for 16 language selections, using configured compatible Groq chat models.
- Monaco-based editor with language selection and review results in one workspace.
- Analysis of likely logic, syntax/compilation, runtime, security, concurrency, resource, and performance defects. Submitted code is never run.
- Structured complexity estimates for the original source and optional estimates for a sufficiently defined proposed correction.
- Deterministic health score and score breakdown, calculated on the backend from normalized findings.
- Independent issue type (`bug` or `risk`) and severity (`critical`, `high`, `medium`, `low`) classification.
- Individual **Apply Fix** and transactional **Apply All Fixes** using a shared client patch engine.
- Canonical patch contracts with SHA-256 identity for the reviewed source, exact original source anchors, replacement text, and verified ranges.
- Stale-source, already-applied, ambiguous-anchor, invalid-metadata, and overlapping-patch detection.
- Original and proposed-source syntax validation; diagnostic comparison blocks newly introduced confirmed syntax errors.
- Rollback on syntax regression, guarded **Undo Last Fix**, and **Re-review Updated Code**.
- Groq model discovery, configured model priority, bounded retries/fallback, request timeouts, total review budgets, and controlled provider errors.
- AbortController cancellation and guards against late reviews replacing results for newer code, language, or review sessions.
- JWT authentication, bcrypt password hashing, and MongoDB/Mongoose user storage.
- Central backend environment parsing, CORS allowlisting, request limits, endpoint-specific rate limits, and in-process concurrency gates.
- Offline regression suite, language and security fixtures, patch tests, and an explicitly opt-in live benchmark runner.

## Technology

| Area | Technologies |
| --- | --- |
| Frontend | React 18, Vite 5, Monaco Editor, Axios, Tailwind CSS, Framer Motion |
| Backend | Node.js 18+, Express 4, JavaScript ES modules |
| Database | MongoDB, Mongoose |
| AI integration | Groq SDK, configurable model discovery and bounded fallback |
| Security | JWT (`jsonwebtoken`), bcrypt (`bcryptjs`), CORS allowlist, security headers, request validation and rate limiting |
| Deterministic validation | TypeScript parser API, Python `ast.parse`, GCC/G++, `javac` (availability depends on host tools) |
| Testing | Node.js built-in test runner, mocked provider tests, patch and syntax regression fixtures, ESLint |

## Screenshots

These repository screenshots show the current landing page and feature overview.

![Debugify landing page and sample review panel](Website.png)

## Architecture

### A. High-level system architecture

```mermaid
flowchart LR
  subgraph U[User]
    Person[Developer]
  end

  subgraph FE[Frontend - React and Vite]
    Page[ReviewPage]
    Monaco[Monaco Editor]
    Axios[Axios REST API client]
    Hook[useCodeReview and request gate]
    PatchUI[ReviewPanel and transactional patch engine]
  end

  subgraph BE[Backend - Express]
    HTTP[Security headers, CORS, JSON limits]
    Policy[Request validation]
    Limits[Rate limits and concurrency gates]
    Auth[Authentication service]
    Review[Review route]
    GroqSvc[Groq review service]
    Syntax[Shared syntax validation service]
    Contract[Response and canonical patch validation]
    Metrics[Analysis metrics and health scoring]
  end

  subgraph DB[Database]
    Mongo[(MongoDB via Mongoose)]
  end

  subgraph EXT[External services]
    Groq[Groq model API]
  end

  Person --> Page
  Page <--> Monaco
  Page --> Hook --> Axios --> HTTP --> Policy --> Limits
  Limits --> Review --> GroqSvc --> Groq
  GroqSvc --> Contract --> Syntax
  Contract --> Metrics --> Axios
  Limits --> Auth --> Mongo
  Auth --> Axios
  Syntax --> Axios
  Axios --> PatchUI --> Monaco
  Contract -->|source-verified patch metadata| Axios
```

Review and syntax endpoints are public and rate limited; authentication protects only `GET /api/auth/me`. The diagram shows the shared syntax service as an available backend component. In review generation, deterministic syntax findings are currently merged only for C and C++.

### B. AI code review pipeline

```mermaid
flowchart TD
  Submit[User submits source and language] --> Validate[Validate source, language, size and line count]
  Validate -->|invalid| RequestError[Controlled 4xx response]
  Validate --> General[General and review rate limits]
  General --> Capacity[Review concurrency gate]
  Capacity -->|full| Overload[Controlled 503 overload]
  Capacity --> Discover[Discover active compatible models]
  Discover --> Select[Select models in configured priority]
  Select --> Prompt[Build separated system and untrusted source messages]
  Prompt --> Call[Groq completion with timeout and abort signal]
  Call -->|temporary failure| Retry{Retry budget remains?}
  Retry -->|yes| Backoff[Bounded backoff and Retry-After]
  Backoff --> Call
  Retry -->|no or model unavailable| Fallback{Compatible fallback model?}
  Fallback -->|yes| Call
  Fallback -->|no| ProviderError[Controlled provider error]
  Call -->|cancelled| Cancel[Stop attempts and return no review]
  Call -->|truncated| Recover[Bounded token recovery if configured]
  Recover --> Call
  Call -->|response| Parse[Parse JSON / existing repair path]
  Parse --> Schema[Strict schema, field and line validation]
  Schema -->|invalid| Retry
  Schema --> Normalize[Normalize findings and legacy aliases]
  Normalize --> Syntax{C or C++ source?}
  Syntax -->|yes| Check[Shared syntax checker]
  Syntax -->|no| Analysis[Validated analysis]
  Check --> Analysis
  Analysis --> Complexity[Validated structured complexity analysis]
  Complexity --> Score[Deterministic backend score and counts]
  Score --> Report[System Analysis Report with canonical patch metadata]
```

Retries are bounded by environment-configured per-model attempts, total attempts, time budget, and token recovery settings. Source-anchor verification for canonical patches is part of backend finding normalization before metrics are calculated. Cancellation stops provider retries and backoff. Invalid model output never becomes a fabricated clean review; exhaustion returns a controlled error.

### C. Automatic patch application architecture

```mermaid
flowchart TD
  Finding[AI-generated proposed correction] --> BackendAnchor[Backend verifies source anchor and range]
  BackendAnchor -->|manual or unverifiable| Manual[Manual fix explanation; no automatic patch]
  BackendAnchor -->|verified| Contract[Canonical patch contract]
  Contract --> Identity[Reviewed source SHA-256 identity]
  Identity --> Match[Frontend exact matching first]
  Match --> Relocate[Unique verified fallback anchor only]
  Relocate --> Conflict[Stale, already-applied, invalid and overlap checks]
  Conflict -->|rejected / ambiguous| Reject[Structured rejection reason]
  Conflict -->|safe patch candidates| Proposal[Build proposed source without editor mutation]
  Proposal --> Before[Validate original source]
  Before --> After[Validate proposed corrected source]
  After --> Compare[Compare diagnostics]
  Compare -->|new confirmed syntax error| Rollback[Reject complete transaction / rollback]
  Compare -->|checker unavailable or unsupported| Confirm[Require explicit confirmation]
  Compare -->|passed, improved, unchanged errors| Accept[Commit editor update]
  Confirm -->|declined| Reject
  Confirm -->|accepted and snapshot current| Accept
  Accept --> Undo[Guarded Undo Last Fix]
  Accept --> ReReview[Re-review Updated Code]
```

Individual and bulk application use the same patch and validation engine. Ranges are applied from the bottom upward. Bulk application is transactional: validation failure does not leave a partial editor update. Syntax validation checks parsing/compilation only; it does not verify behavior or security.

### D. Request lifecycle sequence

```mermaid
sequenceDiagram
  participant User as User
  participant UI as React frontend
  participant API as Express backend
  participant Groq as Groq provider
  participant Syntax as Syntax validation service

  User->>UI: Submit source and language
  UI->>UI: Capture source/language/review session snapshot
  UI->>API: POST /api/review (AbortSignal)
  API->>API: Validate, rate-limit and acquire review capacity
  API->>Groq: Discover models and request structured analysis
  alt Primary model returns a valid response
    Groq-->>API: Model content and usage metadata
  else Recoverable provider or response failure
    Groq-->>API: Error, invalid JSON or truncated response
    API->>Groq: Bounded retry, token recovery or fallback model request
  end
  API->>API: Parse, validate, normalize, score and verify patch anchors
  opt C or C++ review
    API->>Syntax: Parse/compile syntax only
    Syntax-->>API: Status and diagnostics
  end
  API-->>UI: Canonical review or controlled error
  UI->>UI: Reject result if request/source/language is outdated
  UI-->>User: Render report and verified fixes

  opt Active review is cancelled
    User->>UI: Cancel Review
    UI->>API: Abort request
    API->>Groq: Abort active request and stop retries/backoff
  end

  opt User applies a fix
    User->>UI: Apply Fix / Apply All Fixes
    UI->>UI: Match anchors, detect stale/conflicting fixes, prepare transaction
    UI->>Syntax: Validate original and proposed source
    Syntax-->>UI: Diagnostics and validation states
    UI->>UI: Compare diagnostics and reject regression or request unavailable-check confirmation
    UI-->>User: Commit, reject, or rollback with structured outcome
    User->>UI: Undo or Re-review Updated Code
  end
```

### E. Security architecture

```mermaid
flowchart LR
  Client[Browser / API client] --> Cors[CORS origin allowlist]
  Cors --> Headers[Security response headers]
  Headers --> Body[JSON body-size limits]
  Body --> Validate[Request and source validation]
  Validate --> Rate[Per-endpoint rate limits]
  Rate --> Gate[Review / syntax concurrency gates]
  Gate --> Routes[Public review and syntax routes]
  Routes --> Prompt[Submitted source kept as untrusted data]
  Prompt --> Provider[Groq over provider SDK]
  Routes --> Checker[Syntax-only parser/compiler calls]
  Checker --> Process[Argument arrays, minimized environment, timeout and output cap]
  Process --> Temp[Unique temporary files and cleanup]
  AuthClient[Auth client] --> AuthAPI[Register / login / me]
  AuthAPI --> Hash[bcrypt password hashing]
  AuthAPI --> JWT[HS256 JWT verification and expiration]
  JWT --> UserDB[(MongoDB user records)]
  Routes --> SafeErrors[Controlled errors; no source or provider body in logs]
```

Review and syntax routes remain public. `GET /api/auth/me` requires a bearer JWT. Syntax checkers never execute the submitted program; timeouts and temporary directories reduce exposure but do not provide complete operating-system isolation.

## Supported languages

AI review support and deterministic syntax support are different capabilities. AI analysis is model-generated. Deterministic checkers parse or compile isolated snippets and can be unavailable when the host tool is missing.

| Language selection | AI review | Deterministic syntax check | Scope and requirements |
| --- | --- | --- | --- |
| JavaScript, Node.js | Yes | Yes | TypeScript parser in JavaScript parse mode; no runtime execution or project type-check. |
| JSX / React JSX | Yes | Yes | JSX-aware TypeScript parser mode; not a React build or dependency check. |
| TypeScript | Yes | Yes | TypeScript parser syntax diagnostics; no project type-check. |
| TSX | Yes | Yes | TSX-aware TypeScript parser; no project type-check. |
| Python | Yes | Yes | `python` on Windows or `python3` elsewhere, using `ast.parse`; Python interpreter must be installed. |
| Java | Yes | Yes | `javac` isolated compilation with annotation processing disabled; missing external types/dependencies may make results unavailable. |
| C | Yes | Yes | `gcc` with syntax-only flags; compiler and required headers must be available. |
| C++ | Yes | Yes | `g++` with syntax-only flags; compiler and required headers must be available. |
| SQL | Yes | No | No database dialect/parser is invoked. |
| Go | Yes | No | No Go compiler/parser is invoked. |
| Rust | Yes | No | No Rust compiler/parser is invoked. |
| PHP | Yes | No | No PHP parser/runtime is invoked. |
| HTML | Yes | No | No HTML parser is invoked. |
| CSS | Yes | No | No CSS parser is invoked. |
| Bash | Yes | No | No shell parser is invoked and source is never executed. |

Aliases include `js`, `ts`, `py`, `c++`, `react`, `javascriptreact`, `typescriptreact`, `node`, `sh`, and `golang`. Unsupported languages, missing tools, timeouts, skipped checks, and internal errors are not represented as successful syntax validation. A successful syntax check is not proof of functional correctness, dependency resolution, security, or project-wide build success.

## Project structure

```text
.
├── README.md
├── Website.png                       # Landing-page screenshot
├── Website1.png                      # Feature overview screenshot
├── client/
│   ├── .env.example
│   ├── .eslintrc.cjs
│   ├── .eslintignore
│   └── src/
│       ├── api/axios.js               # Shared REST client and API base URL
│       ├── components/                # Monaco editor, review panel, navigation and modals
│       ├── context/AuthContext.jsx    # Client authentication state
│       ├── hooks/useCodeReview.js     # Cancellation and review request state
│       ├── pages/                     # Landing, review, auth, features, docs and blog pages
│       └── utils/
│           ├── applyFixes.js          # Canonical patch matching and application
│           ├── fixTransaction.js      # Validation, diagnostic compare, commit/rollback/undo
│           ├── reviewRequest.js       # Request session and source freshness guards
│           └── complexityDisplay.js  # Legacy/new complexity presentation adapter
└── server/
    ├── .env.example
    ├── index.js                       # Config validation, Mongo readiness and Express setup
    ├── config/
    │   ├── db.js                      # MongoDB connection
    │   └── env.js                     # Central environment defaults and validation
    ├── middleware/
    │   ├── httpSecurity.js            # CORS, headers and safe error responses
    │   └── rateLimit.js               # Endpoint-specific per-process limits
    ├── models/User.js                 # User schema and bcrypt hooks
    ├── routes/
    │   ├── auth.js                    # Register, login and JWT-protected profile
    │   ├── review.js                  # Public AI review endpoint
    │   └── syntax.js                  # Public deterministic syntax endpoint
    ├── services/
    │   ├── groqService.js             # Prompt, model discovery, retries and response contract
    │   ├── reviewMetrics.js           # Deduplication, deterministic score and counts
    │   ├── patchContract.js           # SHA-256 identity and backend anchor verification
    │   ├── syntaxService.js           # Shared parser/compiler process handling
    │   ├── requestPolicy.js           # Shared language, source and auth validation
    │   └── concurrencyGate.js         # Bounded expensive work
    ├── benchmarks/
    │   ├── review-cases.js            # Cross-language expected-result fixtures
    │   └── evaluate.js                # Precision/recall and quality metric evaluator
    ├── scripts/
    │   ├── run-regression-tests.js    # Offline test discovery; excludes live acceptance
    │   └── benchmark-live.js          # Explicit opt-in, bounded provider benchmark
    └── tests/                         # Offline, mocked API, security, syntax and patch tests
```

### Important pipeline modules

- **`groqService.js`** builds the review prompt, discovers available models, performs bounded retry/fallback, parses and validates model responses, merges C/C++ diagnostics, verifies patches, and returns the review object.
- **`reviewMetrics.js`** deduplicates same-root-cause findings for scoring and applies backend severity deductions and score caps.
- **`patchContract.js`** verifies proposed original-source anchors and creates a canonical patch carrying the verified range and SHA-256 reviewed-source identity.
- **`syntaxService.js`** centralizes TypeScript/JSX parsing and isolated Python, C/C++, and Java checks; child processes have timeouts, bounded output, cancellation and temp cleanup.
- **`requestPolicy.js`**, **`concurrencyGate.js`**, and **`env.js`** centralize request bounds, in-process workload limits, and validated server settings.
- **`applyFixes.js`** matches and applies safe, non-overlapping patches in descending source order. **`fixTransaction.js`** validates the original and proposal, compares diagnostics, commits atomically, or rejects/rolls back; undo is guarded against subsequent edits.
- **`useCodeReview.js`**, **`reviewRequest.js`**, and **`ReviewPage.jsx`** manage cancellation, request identity, source/language snapshots, stale response rejection, fix operations, undo, and re-review.

## Installation and configuration

### Requirements

- Node.js 18 or newer and npm.
- MongoDB (local or hosted) for account registration/login and `/api/auth/me`.
- A Groq API key for AI reviews.
- A private JWT secret of at least 32 characters and 12 distinct characters.
- Optional deterministic checker tools: Python, `gcc`, `g++`, and `javac` as applicable. JavaScript-family parsing uses the server's installed `typescript` dependency.

### Clone and install

```bash
git clone https://github.com/aryansingh0059/Debugify.git
cd Debugify

cd server
npm install
```

In another terminal:

```bash
cd Debugify/client
npm install
```

### Configure the backend

Copy the safe template and edit `server/.env`:

```bash
cd server
cp .env.example .env
```

PowerShell equivalent: `Copy-Item .env.example .env`.

Generate a high-entropy JWT secret with Node.js:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Set `GROQ_API_KEY`, `MONGODB_URI`, and `JWT_SECRET` to real private values. Example credentials are placeholders and are rejected during startup. Do not commit `.env` files or paste server credentials into client variables.

### Backend environment variables

Defaults and accepted ranges come from `server/config/env.js`; `server/.env.example` documents the complete runtime set.

| Variable | Default | Purpose |
| --- | --- | --- |
| `GROQ_API_KEY` | Required | Groq server-side API key; placeholders and too-short values are rejected. |
| `GROQ_MODELS` | `openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.6-27b` | Preferred model order; discovery filters inactive/incompatible models. Availability is provider-dependent. |
| `GROQ_REQUEST_TIMEOUT_MS` | `25000` | Per-provider-request timeout (1,000–120,000 ms). |
| `GROQ_MAX_ATTEMPTS_PER_MODEL` | `2` | Attempts per model (1–5). |
| `GROQ_MAX_TOTAL_ATTEMPTS` | `6` | Total attempts across model fallback (1–15). |
| `GROQ_REVIEW_TIME_BUDGET_MS` | `70000` | End-to-end review budget (1,000–180,000 ms). |
| `GROQ_MAX_COMPLETION_TOKENS` | `4000` | Initial completion token cap (256–16,000). |
| `GROQ_RECOVERY_MAX_TOKENS` | `6000` | Upper cap for bounded truncation recovery (256–24,000). |
| `GROQ_MAX_TOKEN_RECOVERY_ATTEMPTS` | `1` | Token-limit recovery attempts (0–2). |
| `GROQ_RETRY_BACKOFF_BASE_MS` / `GROQ_RETRY_BACKOFF_MAX_MS` | `250` / `4000` | Exponential retry delay bounds; `Retry-After` is honored within the total budget. |
| `MONGODB_URI` | Required | MongoDB connection URI. Legacy `MONGO_URI` is accepted only when canonical `MONGODB_URI` is absent. |
| `JWT_SECRET` | Required | Private HS256 signing secret; at least 32 characters and 12 distinct characters. Tokens expire in 30 days. |
| `PORT` | `5000` | HTTP listening port (1–65,535). |
| `NODE_ENV` | `development` | `development`, `test`, or `production`. |
| `CLIENT_URL` | Empty outside production | Exact browser origin for CORS; required in production, no URL path. |
| `TRUST_PROXY_HOPS` | `0` | Trusted proxy hop count (0–5). Set only to match the real deployment topology. |
| `JSON_BODY_LIMIT_BYTES` / `AUTH_BODY_LIMIT_BYTES` | `1000000` / `16384` | JSON request body caps. |
| `MAX_CODE_CHARS` / `MAX_CODE_LINES` | `120000` / `1000` | Shared source size bounds for review and syntax routes. |
| `GENERAL_RATE_WINDOW_MS` / `GENERAL_RATE_MAX` | `900000` / `120` | General request window and maximum per process/IP. |
| `REVIEW_RATE_WINDOW_MS` / `REVIEW_RATE_MAX` | `900000` / `20` | Review request window and maximum per process/IP. |
| `SYNTAX_RATE_WINDOW_MS` / `SYNTAX_RATE_MAX` | `900000` / `60` | Syntax request window and maximum per process/IP. |
| `AUTH_RATE_WINDOW_MS` / `AUTH_RATE_MAX` | `900000` / `10` | Login/register request window and maximum per process/IP. |
| `REVIEW_MAX_CONCURRENT` / `SYNTAX_MAX_CONCURRENT` | `3` / `4` | Concurrent expensive operations per process. Excess work receives `503`. |
| `SYNTAX_TIMEOUT_MS` / `SYNTAX_MAX_OUTPUT_BYTES` | `5000` / `65536` | Child-process timeout and combined stdout/stderr output limit. |
| `TEST_PORT` | `5000` | Optional port override for the live HTTP acceptance test only. |

`MONGODB_URI` and `MONGO_URI` must not be set to conflicting values. Production startup fails safely on missing required credentials, weak JWT secrets, malformed values, invalid proxy counts, or missing production CORS origin.

### Configure the frontend

Copy `client/.env.example` to `client/.env` if you need to override defaults:

```bash
cd client
cp .env.example .env
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:5000` | Backend API origin embedded at Vite build time. Set the deployed HTTPS API origin before a production build. |
| `VITE_EMAILJS_SERVICE_ID` | Demo identifier | Optional contact-form service identifier. |
| `VITE_EMAILJS_TEMPLATE_ID` | Demo identifier | Optional contact-form template identifier. |
| `VITE_EMAILJS_PUBLIC_KEY` | Demo identifier | Optional public EmailJS key. This is intentionally a public client value, not a server credential. |

Every `VITE_*` value is included in the browser bundle. Never place Groq, MongoDB, or JWT secrets in client configuration.

### Run locally

Terminal 1, backend:

```bash
cd server
npm run dev
```

Terminal 2, frontend:

```bash
cd client
npm run dev
```

The backend validates configuration and waits for MongoDB before listening on port `5000` by default. Vite's default development server is at `http://localhost:5173`.

## API reference

All paths below are relative to the backend origin. Review and syntax endpoints are **public** and rate limited. Only `GET /api/auth/me` requires a bearer token.

| Method | Endpoint | Authentication | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | API name, status, and endpoint overview. |
| `GET` | `/health` | Public | Process liveness, uptime, timestamp, and environment. Does not prove Groq is reachable. |
| `POST` | `/api/auth/register` | Public | Create an account and return profile plus JWT. |
| `POST` | `/api/auth/login` | Public | Verify credentials and return profile plus JWT. |
| `GET` | `/api/auth/me` | Bearer JWT | Verify token and return the current user profile. |
| `POST` | `/api/review` | Public | Generate a structured AI code review. |
| `POST` | `/api/validate-syntax` | Public | Run the shared deterministic syntax checker for the selected language. |

### Authentication

Register:

```http
POST /api/auth/register
Content-Type: application/json
```

```json
{"name":"Ada Developer","email":"ada@example.com","password":"a-long-user-password"}
```

Successful registration returns HTTP `201`, user profile fields (`_id`, `name`, `email`, `mobile`, `location`, `avatar`, `plan`) and `token`. Login accepts `{ "email", "password" }` and returns the same profile fields plus `token` with HTTP `200`. Passwords are bcrypt-hashed and not returned.

Authenticated profile request:

```http
GET /api/auth/me
Authorization: Bearer <JWT>
```

Returns `{ "success": true, "user": { ... }, ...profileFields }`. Invalid, expired, malformed, or missing tokens return HTTP `401`.

### AI review

```http
POST /api/review
Content-Type: application/json
```

```json
{
  "code": "function add(a, b) { return a + b; }",
  "language": "javascript"
}
```

The language must be supported and source must satisfy the configured character/line limits. The endpoint also rejects very short or non-code-looking input. Success returns a canonical review object with fields including:

```json
{
  "id": "analysis_…",
  "reviewedSourceId": "<64-character SHA-256 hex digest>",
  "language": "JavaScript",
  "detectedLanguage": "JavaScript",
  "selectedLanguage": "JavaScript",
  "summary": "Review summary.",
  "findings": [],
  "recommendations": [],
  "complexityAnalysis": {
    "original": {
      "status": "analyzed",
      "target": "Submitted snippet",
      "terminationRisk": "none",
      "timeComplexity": {
        "status": "analyzed",
        "value": "O(1)",
        "explanation": "A fixed number of operations is performed.",
        "assumptions": [],
        "cases": {"bestCase":"O(1)","averageCase":"O(1)","worstCase":"O(1)"}
      },
      "auxiliarySpace": {
        "status": "analyzed",
        "value": "O(1)",
        "explanation": "No input-sized auxiliary structure is allocated.",
        "assumptions": []
      }
    }
  },
  "timeComplexity": "O(1)",
  "timeComplexityExplanation": "A fixed number of operations is performed.",
  "spaceComplexity": "O(1)",
  "spaceComplexityExplanation": "No input-sized auxiliary structure is allocated.",
  "healthScore": 100,
  "status": "EXCELLENT",
  "bugsCount": 0,
  "warningsCount": 0,
  "suggestionsCount": 0,
  "severityCounts": {"critical":0,"high":0,"medium":0,"low":0},
  "scoreBreakdown": {
    "startingScore": 100,
    "totalDeduction": 0,
    "recommendationDeduction": 0,
    "beforeCaps": 100,
    "caps": [],
    "appliedCap": null,
    "finalScore": 100,
    "status": "EXCELLENT"
  }
}
```

`complexityAnalysis.corrected` is optional and only included when the fixes define a sufficiently complete correction. Legacy top-level complexity values are backend-generated aliases of `complexityAnalysis.original`. `bugs` and `suggestions` are compatibility aliases for findings and recommendations.

A finding includes `issueType` (`bug` or `risk`), severity (`critical`, `high`, `medium`, `low`), category, certainty, issue/fix text, source line/range, and manual/patch information. A patch is only included when verified against submitted source:

```json
{
  "id": "finding-1",
  "issueType": "bug",
  "certainty": "confirmed",
  "severity": "medium",
  "category": "logic",
  "line": 1,
  "startLine": 1,
  "endLine": 1,
  "issue": "The condition skips a valid boundary input.",
  "fix": "Include the boundary value in the loop condition.",
  "isManual": false,
  "patch": {
    "findingId": "finding-1",
    "startLine": 1,
    "endLine": 1,
    "originalCode": "while (i < limit)",
    "replacementCode": "while (i <= limit)",
    "reviewedSourceId": "<64-character SHA-256 hex digest>",
    "status": "ready"
  }
}
```

The patch example illustrates field shape, not an actual analysis. Patch metadata can be withheld and the fix marked manual when source anchors are missing, invalid, ambiguous, overlapping, or require coordinated edits.

Health scoring starts at 100 and deducts 30/20/10/5 for critical/high/medium/low findings, deduplicating same-root-cause findings at one location. Recommendations deduct zero. Score caps apply for confirmed critical findings, confirmed high findings, confirmed syntax-invalid code, and termination risks. This is a deterministic heuristic, not a correctness/security guarantee.

### Syntax validation

```http
POST /api/validate-syntax
Content-Type: application/json
```

```json
{"code":"const answer = 42;","language":"javascript"}
```

Response includes a `status` of `valid`, `invalid`, `unsupported`, `unavailable`, `timeout`, `error`, or `skipped`; `valid` compatibility boolean; checker; scope; diagnostics; and optional reason/error. Only a completed check without syntax errors has `valid: true`. An unknown language can receive an explicit `unsupported` response rather than an error that implies invalid source.

### Error format and status codes

Standard API errors use `{ "code": "ERROR_CODE", "error": "Actionable message." }`. Authentication responses also include the legacy `message` field.

| HTTP status | Meaning |
| --- | --- |
| `400` | Invalid JSON, invalid request, unsupported AI review language, or insufficient/non-code input. |
| `401` | Missing or invalid bearer token / invalid login credentials. |
| `403` | Disallowed browser origin. |
| `413` | Request body or submitted source exceeds limits. |
| `429` | General, review, syntax, or authentication rate limit reached. |
| `500` | Unexpected internal error with a sanitized response. |
| `502` | Provider rejected an invalid review request. |
| `503` | Provider unavailable, retry budget exhausted, or local concurrency capacity full. |

Syntax checker states are normally returned as a structured HTTP `200` result; request validation and service overload failures use error statuses.

## Security and reliability

- **Configuration:** required Groq, MongoDB, and JWT values are centrally validated before the server listens. Secrets stay server-side.
- **Transport policy:** CORS is allowlisted; production requires `CLIENT_URL`. Security headers, JSON body limits, source character/line bounds, and shared language validation are applied.
- **Abuse controls:** separate in-memory rate limits exist for general, review, syntax, and auth routes. Review and syntax work have bounded per-process concurrency.
- **Authentication:** passwords are bcrypt-hashed; `/api/auth/me` verifies HS256 JWT signatures and expiry. Review and syntax remain public for compatibility.
- **AI boundaries:** source is sent as untrusted data in a separate user message. Prompt instructions tell the model to ignore source-embedded requests. This is a mitigation, not a guarantee against prompt injection.
- **Provider reliability:** model discovery caches compatible model IDs; request timeout, attempt ceilings, total review budget, bounded backoff, token recovery, cancellation, and fallback are controlled by server configuration.
- **Syntax process handling:** source is parsed/compiled with argument-array process execution; submitted programs are not launched. Child output/time is bounded, process environments are minimized, cancellation is propagated, and unique temporary directories are removed.
- **Error handling:** normal production responses do not expose stack traces, credentials, source text, or raw provider bodies. Diagnostics are limited to operational metadata.

Rate-limit counters and concurrency gates are **per process**, not shared among replicas. The syntax subprocesses still run under the server's OS account; process timeouts and compiler syntax-only flags do not provide complete sandbox, memory, or CPU isolation. Use infrastructure-level isolation before exposing compilers to hostile traffic at scale.

## Tests and benchmarks

### Commands

From `server/`:

```bash
npm test                 # Offline regression suite; excludes acceptance.test.js
npm run test:regression  # Same mocked/local suite
npm run test:acceptance  # Opt-in live HTTP acceptance; may invoke Groq
npm run benchmark:live   # Opt-in bounded live model benchmark; requires explicit environment gate
```

From `client/`:

```bash
npm run lint
npm run build
npm run preview
```

The regression suite includes configuration/security tests, mocked Groq retry/fallback and response contract tests, syntax checker tests, complexity and scoring tests, patch contract tests, fix transaction/undo tests, cancellation/outdated-response tests, and UI contract tests. Apply All tests include real tool-conditional compiler checks when available; they do not execute submitted programs.

### Live benchmark is opt-in

The fixtures are in `server/benchmarks/review-cases.js`; expected response evaluation is in `server/benchmarks/evaluate.js`. The corpus covers all AI review language selections and examples for clean code, syntax and logical defects, security, concurrency, resource management, performance, and prompt injection. It never executes fixture source.

The evaluator reports:

- **Finding precision/recall:** expected category and issue type matches, with unmatched findings as false positives and missed expected findings as false negatives.
- **Recommendation precision/recall:** expected recommendation categories against returned recommendations.
- **Severity accuracy:** whether matched severity falls within the fixture's accepted range.
- **Complexity accuracy:** exact normalized bound matches for fixture time/space expectations.
- **Patch success:** whether expected automatic/manual/no-patch outcomes match returned source-verified patch metadata.
- **Response reliability:** whether the result satisfies the canonical response shape, including score and source identity.

Mocked tests verify pipeline and evaluator behavior; they do **not** measure LLM detection quality. The live script is deliberately not run in ordinary tests. To intentionally call Groq:

```bash
cd server
RUN_LIVE_REVIEW_BENCHMARK=1 npm run benchmark:live
```

It processes at most five fixtures sequentially, sets one provider attempt per review, and caps completion output at 4,000 tokens per attempt (up to 20,000 completion tokens across the run, plus model-discovery traffic). It writes `server/benchmarks/latest-live-report.json`, which is gitignored. No live model-quality result is claimed by this repository's mocked tests.

## Production deployment

1. Install dependencies separately in `server/` and `client/`; use a supported Node.js 18+ runtime.
2. Configure `GROQ_API_KEY`, `MONGODB_URI`, a strong private `JWT_SECRET`, `NODE_ENV=production`, and the exact frontend `CLIENT_URL`.
3. Set `TRUST_PROXY_HOPS` only to match the known reverse-proxy path. Terminate HTTPS at a trusted edge and verify forwarded client IP behavior.
4. Set frontend `VITE_API_URL` to the public HTTPS API origin **before** `npm run build`; Vite embeds it in the generated bundle.
5. Build with `npm run build` from `client/`, serve `client/dist` using a static host/CDN, and run `npm start` from `server/` under a process supervisor.
6. Ensure MongoDB and Groq network access. Install Python/`gcc`/`g++`/`javac` on the backend host only if those checker paths are needed.
7. Before production exposure, decide how to provide distributed rate/concurrency limits and OS-level syntax checker isolation for multi-instance or hostile-input deployments.
8. Run the opt-in acceptance test against staging only when provider calls are intended; monitor provider failures, resource usage, and cancellation behavior.

The server waits for MongoDB connectivity before binding its HTTP port. `/health` is a process liveness endpoint, not a comprehensive database/provider readiness probe.

## Limitations

- AI review may miss defects or report false positives. The benchmark suite does not establish measured model accuracy until the live benchmark has been intentionally run and reviewed.
- Complexity estimates depend on model reasoning, snippet scope, hidden helper implementations, and stated assumptions.
- Syntax validation is language/tool dependent and limited to isolated snippets. It does not guarantee correctness, security, dependency resolution, full project type-checking, or a successful application build.
- Compiler processes are not fully isolated from the host OS account and have no complete OS-level memory/CPU sandbox.
- Rate limits and concurrency bounds are local to one process and can be multiplied by horizontally scaled replicas.
- Live provider-quality testing and production load testing have not been established by offline regression results.
- No public live deployment URL is currently configured.

## Future enhancements

These are potential follow-up projects, not current features:

- Docker and Docker Compose development/deployment setup.
- Jenkins CI/CD pipeline and automated release workflow.
- AWS EC2 deployment with Nginx reverse proxy and managed HTTPS.
- Redis-backed distributed rate limiting and cluster-wide concurrency controls.
- Stronger compiler isolation using dedicated containers or OS sandboxing.
- GitHub repository/PR integration and project-wide multi-file analysis.
- Production monitoring, tracing, alerting, and provider-cost observability.
- Larger, reviewed live benchmark sets and repeatable model-quality comparisons.
