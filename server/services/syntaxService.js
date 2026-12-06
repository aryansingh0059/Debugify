import { spawn } from "child_process";
import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { createRequire } from "module";
import { getServerConfig } from "../config/env.js";

const require = createRequire(import.meta.url);
let defaultTypeScript = null;
try { defaultTypeScript = require("typescript"); } catch {}

export const SYNTAX_STATUSES = Object.freeze([
  "valid", "invalid", "unsupported", "unavailable", "timeout", "error", "skipped",
]);
const { timeoutMs: DEFAULT_TIMEOUT_MS, outputLimitBytes: MAX_OUTPUT_BYTES } = getServerConfig().syntax;

// This limits input exposure and never runs the submitted program, but native
// compiler subprocesses still share the server account's OS permissions. This
// is process hygiene, not a complete operating-system sandbox.

const result = (status, checker, diagnostics = [], extra = {}) => ({
  status,
  // Compatibility boolean: only completed, error-free parsing is true.
  valid: status === "valid",
  checker,
  scope: "isolated-snippet",
  diagnostics,
  ...(status === "unsupported" || status === "unavailable" || status === "skipped"
    ? { skipped: true }
    : {}),
  ...(diagnostics[0] ? { error: diagnostics[0].message } : {}),
  ...extra,
});

const diagnostic = (message, { line = null, column = null, severity = "error", checker } = {}) => ({
  ...(Number.isInteger(line) && line > 0 ? { line } : {}),
  ...(Number.isInteger(column) && column > 0 ? { column } : {}),
  severity,
  message: String(message).trim().slice(0, 2000),
  ...(checker ? { checker } : {}),
});

const cleanEnv = () => {
  const env = { PATH: process.env.PATH || "" };
  for (const key of ["SYSTEMROOT", "WINDIR", "TMP", "TEMP", "TMPDIR"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
};

const runProcess = (spawnImpl, command, args, {
  timeoutMs = DEFAULT_TIMEOUT_MS,
  input,
  cwd,
  outputLimit = MAX_OUTPUT_BYTES,
  signal,
} = {}) => new Promise((resolve) => {
  let child;
  let stdout = "";
  let stderr = "";
  let settled = false;
  let outputTruncated = false;
  let outputBytes = 0;
  let timedOut = false;
  let cancelled = false;
  let timer;
  let killGraceTimer;
  let abortProcess = () => {};
  const finish = (value) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    clearTimeout(killGraceTimer);
    signal?.removeEventListener("abort", abortProcess);
    resolve({ ...value, stdout, stderr, outputTruncated });
  };
  const appendBounded = (current, chunk) => {
    const remaining = Math.max(0, outputLimit - outputBytes);
    if (Buffer.byteLength(chunk) > remaining) outputTruncated = true;
    if (!remaining) return current;
    const bounded = Buffer.from(chunk).subarray(0, remaining);
    outputBytes += bounded.length;
    return current + bounded.toString("utf8");
  };

  try {
    child = spawnImpl(command, args, {
      cwd,
      env: cleanEnv(),
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (err) {
    finish({ spawnError: err });
    return;
  }
  child.stdout?.on("data", (chunk) => { stdout = appendBounded(stdout, chunk); });
  child.stderr?.on("data", (chunk) => { stderr = appendBounded(stderr, chunk); });
  child.on("error", (err) => finish({ spawnError: err }));
  child.on("close", (code, closeSignal) => finish({ code, signal: closeSignal, timedOut, cancelled }));
  abortProcess = () => {
    if (settled || cancelled) return;
    cancelled = true;
    try { child.kill("SIGKILL"); } catch {}
    // Allow the process to close before callers remove its temporary directory.
    killGraceTimer = setTimeout(() => finish({ code: null, cancelled: true }), 500);
  };
  timer = setTimeout(() => {
    timedOut = true;
    try { child.kill("SIGKILL"); } catch {}
    // Prefer close (so temporary resources are not removed while the process
    // is still exiting), with a short fallback for broken process adapters.
    killGraceTimer = setTimeout(() => finish({ code: null, timedOut: true }), 500);
  }, timeoutMs);
  if (signal?.aborted) abortProcess();
  else signal?.addEventListener("abort", abortProcess, { once: true });
  if (input !== undefined && child.stdin) {
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  } else {
    child.stdin?.end();
  }
});

const parseTypeScriptDiagnostics = (ts, code, language) => {
  const lang = language === "tsx" ? ts.ScriptKind.TSX
    : language === "typescript" || language === "ts" ? ts.ScriptKind.TS
      : language === "jsx" || language === "react" ? ts.ScriptKind.JSX : ts.ScriptKind.JS;
  const fileName = lang === ts.ScriptKind.TSX ? "snippet.tsx"
    : lang === ts.ScriptKind.TS ? "snippet.ts"
      : lang === ts.ScriptKind.JSX ? "snippet.jsx" : "snippet.js";
  const file = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, lang);
  return (file.parseDiagnostics || []).map((d) => {
    const pos = d.start ?? 0;
    const lc = file.getLineAndCharacterOfPosition(pos);
    return diagnostic(ts.flattenDiagnosticMessageText(d.messageText, "\n"), {
      line: lc.line + 1, column: lc.character + 1, checker: "typescript-parser",
    });
  });
};

const parseGccDiagnostics = (output, checker) => {
  const diagnostics = [];
  const pattern = /(?:^|\n)([^\n]+):(\d+):(\d+):\s*(fatal error|error|warning|note):\s*([^\n]+)/g;
  let match;
  while ((match = pattern.exec(output)) !== null) {
    diagnostics.push(diagnostic(match[5], {
      line: Number(match[2]), column: Number(match[3]),
      severity: match[4] === "warning" ? "warning" : match[4] === "note" ? "info" : "error",
      checker,
    }));
  }
  return diagnostics;
};

const hasMissingDependency = (diagnostics) => diagnostics.some((d) =>
  /no such file or directory|file not found|cannot find (?:header|include)|fatal error:.*include/i.test(d.message)
);
const knownParseError = (diagnostics) => diagnostics.some((d) =>
  /expected (?:expression|primary-expression|declaration|\{|\}|\(|\)|;|identifier)|stray .* in program|unterminated|missing terminating|syntax error|illegal start of (?:type|expression|statement)|reached end of file while parsing|compiler\.err\.(?:expected|illegal\.start|premature\.eof|unclosed)/i.test(d.message)
);

/** Factory enables deterministic process mocking in unit tests. */
export const createSyntaxService = ({
  spawnImpl = spawn,
  typeScript = defaultTypeScript,
  tempRoot = tmpdir(),
  makeTempDir = mkdtemp,
  writeTextFile = writeFile,
  removePath = rm,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  outputLimit = MAX_OUTPUT_BYTES,
  platform = process.platform,
} = {}) => {
  const execute = (cmd, args, options = {}) => runProcess(spawnImpl, cmd, args, {
    timeoutMs, outputLimit, ...options,
  });

  const check = async (source, requestedLanguage, { skip = false, signal } = {}) => {
    if (signal?.aborted) throw Object.assign(new Error("Syntax validation was cancelled."), { name: "AbortError", code: "REQUEST_CANCELLED" });
    if (skip) return result("skipped", "none", [], { reason: "Syntax validation was intentionally skipped." });
    if (typeof source !== "string") return result("error", "input", [diagnostic("Code must be a string.", { checker: "input" })]);
    const language = String(requestedLanguage || "").trim().toLowerCase();
    const aliases = new Map([
      ["js", "javascript"], ["node", "javascript"], ["nodejs", "javascript"],
      ["react", "jsx"], ["javascriptreact", "jsx"], ["ts", "typescript"],
      ["typescriptreact", "tsx"], ["py", "python"], ["c++", "cpp"],
    ]);
    const lang = aliases.get(language) || language;

    if (["javascript", "jsx", "typescript", "tsx"].includes(lang)) {
      if (!typeScript?.createSourceFile || !typeScript?.ScriptKind) {
        return result("unavailable", "typescript-parser", [], { reason: "TypeScript parser is unavailable." });
      }
      try {
        const diagnostics = parseTypeScriptDiagnostics(typeScript, source, lang);
        return diagnostics.length
          ? result("invalid", "typescript-parser", diagnostics, { validation: "syntax-parse-only" })
          : result("valid", "typescript-parser", [], { validation: "syntax-parse-only" });
      } catch (err) {
        if (signal?.aborted) throw err;
        return result("error", "typescript-parser", [diagnostic(err.message, { checker: "typescript-parser" })]);
      }
    }

    if (lang === "python") {
      const command = platform === "win32" ? "python" : "python3";
      const script = "import ast, json, sys\ntry:\n ast.parse(sys.stdin.read())\nexcept SyntaxError as e:\n print(json.dumps({'line': e.lineno, 'column': e.offset, 'message': e.msg}))\n sys.exit(1)";
      try {
        const proc = await execute(command, ["-I", "-S", "-E", "-c", script], { input: source, signal });
        if (proc.cancelled) throw Object.assign(new Error("Syntax validation was cancelled."), { name: "AbortError", code: "REQUEST_CANCELLED" });
        if (proc.spawnError?.code === "ENOENT") return result("unavailable", "python-ast", [], { reason: `${command} is unavailable.` });
        if (proc.timedOut) return result("timeout", "python-ast", [], { reason: "Python parser timed out." });
        if (proc.outputTruncated) return result("error", "python-ast", [diagnostic("Checker output exceeded the configured limit.", { checker: "python-ast" })]);
        if (proc.code === 0) return result("valid", "python-ast", [], { validation: "syntax-parse-only" });
        let parsed;
        try { parsed = JSON.parse(proc.stdout); } catch {}
        if (parsed?.message) return result("invalid", "python-ast", [diagnostic(parsed.message, { line: parsed.line, column: parsed.column, checker: "python-ast" })]);
        return result("error", "python-ast", [diagnostic(proc.stderr || "Python parser failed.", { checker: "python-ast" })]);
      } catch (err) {
        if (signal?.aborted) throw err;
        return result("error", "python-ast", [diagnostic(err.message, { checker: "python-ast" })]);
      }
    }

    if (["c", "cpp"].includes(lang)) {
      const checker = lang === "c" ? "gcc" : "g++";
      let dir;
      try {
        dir = await makeTempDir(join(tempRoot, "debugify-syntax-"));
        const file = join(dir, lang === "c" ? "snippet.c" : "snippet.cpp");
        await writeTextFile(file, source, "utf8");
        const proc = await execute(checker, ["-fsyntax-only", "-fno-diagnostics-color", "-x", lang === "c" ? "c" : "c++", file], { cwd: dir, signal });
        if (proc.cancelled) throw Object.assign(new Error("Syntax validation was cancelled."), { name: "AbortError", code: "REQUEST_CANCELLED" });
        if (proc.spawnError?.code === "ENOENT") return result("unavailable", checker, [], { reason: `${checker} is unavailable.` });
        if (proc.timedOut) return result("timeout", checker, [], { reason: `${checker} timed out.` });
        if (proc.outputTruncated) return result("error", checker, [diagnostic("Checker output exceeded the configured limit.", { checker })]);
        if (proc.code === 0) return result("valid", checker, [], { validation: "compiler-syntax-only" });
        const diagnostics = parseGccDiagnostics(`${proc.stderr}\n${proc.stdout}`, checker);
        if (hasMissingDependency(diagnostics)) return result("unavailable", checker, diagnostics, { reason: "A required header or dependency is unavailable in the isolated snippet." });
        if (knownParseError(diagnostics)) return result("invalid", checker, diagnostics);
        return result("unavailable", checker, diagnostics, { reason: "Compilation failed outside the recognized syntax diagnostics; snippet context or dependencies may be required." });
      } catch (err) {
        if (signal?.aborted) throw err;
        return result("error", lang === "c" ? "gcc" : "g++", [diagnostic(err.message, { checker: lang === "c" ? "gcc" : "g++" })]);
      } finally {
        if (dir) await removePath(dir, { recursive: true, force: true }).catch(() => {});
      }
    }

    if (lang === "java") {
      let dir;
      try {
        dir = await makeTempDir(join(tempRoot, "debugify-syntax-"));
        const match = source.match(/\bpublic\s+(?:(?:final|abstract|sealed|non-sealed)\s+)?(?:class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/);
        const className = match?.[1] || "Main";
        const file = join(dir, `${className}.java`);
        await writeTextFile(file, source, "utf8");
        const proc = await execute("javac", ["-proc:none", "-implicit:none", "-XDrawDiagnostics", "-d", dir, file], { cwd: dir, signal });
        if (proc.cancelled) throw Object.assign(new Error("Syntax validation was cancelled."), { name: "AbortError", code: "REQUEST_CANCELLED" });
        if (proc.spawnError?.code === "ENOENT") return result("unavailable", "javac", [], { reason: "javac is unavailable." });
        if (proc.timedOut) return result("timeout", "javac", [], { reason: "javac timed out." });
        if (proc.outputTruncated) return result("error", "javac", [diagnostic("Checker output exceeded the configured limit.", { checker: "javac" })]);
        if (proc.code === 0) return result("valid", "javac", [], { validation: "isolated-snippet-compilation" });
        const diagnostics = parseJavaDiagnostics(`${proc.stderr}\n${proc.stdout}`);
        if (knownParseError(diagnostics)) return result("invalid", "javac", diagnostics);
        return result("unavailable", "javac", diagnostics, { reason: "Java compilation requires type/dependency context; no syntax-only parser is available." });
      } catch (err) {
        if (signal?.aborted) throw err;
        return result("error", "javac", [diagnostic(err.message, { checker: "javac" })]);
      } finally {
        if (dir) await removePath(dir, { recursive: true, force: true }).catch(() => {});
      }
    }

    return result("unsupported", "none", [], { reason: `Language '${requestedLanguage || "(empty)"}' is unsupported for syntax checking.` });
  };

  return { check };
};

const parseJavaDiagnostics = (output) => {
  const diagnostics = [];
  const pattern = /([^\n]+\.java):(\d+):(\d+):\s+compiler\.([^:\s]+)(?::\s*([^\n]+))?/g;
  let match;
  while ((match = pattern.exec(output)) !== null) {
    diagnostics.push(diagnostic(match[5] ? `compiler.${match[4]}: ${match[5]}` : `compiler.${match[4]}`, {
      line: Number(match[2]), column: Number(match[3]), checker: "javac",
    }));
  }
  if (diagnostics.length === 0 && output.trim()) {
    diagnostics.push(diagnostic(output.trim().slice(0, 2000), { checker: "javac" }));
  }
  return diagnostics;
};

const defaultService = createSyntaxService();
export const checkSyntax = (code, language, options) => defaultService.check(code, language, options);

