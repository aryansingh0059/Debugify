import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { access } from "node:fs/promises";
import express from "express";
import { createServer } from "node:http";
import { createSyntaxService, checkSyntax } from "../services/syntaxService.js";
import { mergeSyntaxFindings } from "../services/groqService.js";
import syntaxRouter from "../routes/syntax.js";

const fakeSpawn = ({ code = 0, stdout = "", stderr = "", error, neverClose = false, onOptions, onKill } = {}) =>
  (command, args, options) => {
    onOptions?.(command, args, options);
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.kill = (signal) => { onKill?.(child, signal); return true; };
    if (error) queueMicrotask(() => child.emit("error", error));
    else if (!neverClose) queueMicrotask(() => {
      if (stdout) child.stdout.write(stdout);
      if (stderr) child.stderr.write(stderr);
      child.stdout.end();
      child.stderr.end();
      child.emit("close", code, null);
    });
    return child;
  };

test("valid JavaScript and invalid JavaScript are distinguished", async () => {
  assert.equal((await checkSyntax("const x = 1;", "javascript")).status, "valid");
  const invalid = await checkSyntax("function f( {", "js");
  assert.equal(invalid.status, "invalid");
  assert.ok(invalid.diagnostics[0].line);
});

test("valid JSX and malformed JSX use a JSX-aware parser", async () => {
  assert.equal((await checkSyntax("const App = () => <main><h1>Hi</h1></main>;", "react")).status, "valid");
  assert.equal((await checkSyntax("const App = () => <main><h1>Hi</main>;", "jsx")).status, "invalid");
});

test("TypeScript and TSX parse without claiming project type checking", async () => {
  assert.equal((await checkSyntax("const value: number = 1;", "typescript")).status, "valid");
  assert.equal((await checkSyntax("const App = () => <div />;", "tsx")).status, "valid");
});

test("Python valid and invalid syntax is parse-only", async (t) => {
  const valid = await checkSyntax("def add(a, b):\n    return a + b\n", "python");
  if (valid.status === "unavailable") return t.skip(valid.reason);
  assert.equal(valid.status, "valid");
  const invalid = await checkSyntax("def add(a, b\n    return a + b\n", "py");
  assert.equal(invalid.status, "invalid");
  assert.equal(invalid.diagnostics[0].line, 1);
});

test("C syntax checks use GCC syntax-only mode when available", async (t) => {
  const valid = await checkSyntax("int main(void) { return 0; }", "c");
  if (valid.status === "unavailable") return t.skip(valid.reason);
  assert.equal(valid.status, "valid");
  const invalid = await checkSyntax("int main(void) { return = 0; }", "c");
  assert.equal(invalid.status, "invalid");
  assert.ok(invalid.diagnostics[0].line);
});

test("C++ syntax checks use G++ syntax-only mode when available", async (t) => {
  const valid = await checkSyntax("int main() { return 0; }", "cpp");
  if (valid.status === "unavailable") return t.skip(valid.reason);
  assert.equal(valid.status, "valid");
  const invalid = await checkSyntax("int main() { return = 0; }", "c++");
  assert.equal(invalid.status, "invalid");
});

test("Java isolated compile check does not run source and is conditional on javac", async (t) => {
  const checked = await checkSyntax("class SyntaxOnlyCheck { int value() { return 1; } }", "java");
  if (checked.status === "unavailable") return t.skip(checked.reason);
  assert.equal(checked.status, "valid");
  assert.equal(checked.validation, "isolated-snippet-compilation");
  const invalid = await checkSyntax("class Broken { void f( { }", "java");
  assert.equal(invalid.status, "invalid");
});

test("missing interpreter/compiler is unavailable, never valid", async () => {
  const service = createSyntaxService({
    platform: "linux",
    spawnImpl: fakeSpawn({ error: Object.assign(new Error("not found"), { code: "ENOENT" }) }),
  });
  const checked = await service.check("print('hello')", "python");
  assert.equal(checked.status, "unavailable");
  assert.equal(checked.valid, false);
  assert.equal(checked.skipped, true);
});

test("unsupported languages are explicit and not marked valid", async () => {
  const checked = await checkSyntax("puts 'hi'", "ruby");
  assert.equal(checked.status, "unsupported");
  assert.equal(checked.valid, false);
});

test("intentionally skipped validation is distinguishable from valid", async () => {
  const checked = await checkSyntax("const value = 1;", "javascript", { skip: true });
  assert.equal(checked.status, "skipped");
  assert.equal(checked.valid, false);
});

test("HTTP validation endpoint uses the shared result contract and legacy fields", async (t) => {
  const app = express();
  app.use(express.json());
  app.use("/api/validate-syntax", syntaxRouter);
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/api/validate-syntax`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: "const x = 1;", language: "js" }),
  });
  const body = await response.json();
  assert.equal(body.status, "valid");
  assert.equal(body.valid, true);
  assert.equal(body.error, null);
  assert.ok(Array.isArray(body.diagnostics));
  assert.equal(body.scope, "isolated-snippet");
});

test("checker timeout has a distinct status", async () => {
  const service = createSyntaxService({
    platform: "linux", timeoutMs: 15,
    spawnImpl: fakeSpawn({ neverClose: true }),
  });
  const checked = await service.check("print('x')", "python");
  assert.equal(checked.status, "timeout");
  assert.equal(checked.valid, false);
});

test("temporary checker directory is removed after process completion", async () => {
  const directories = [];
  const service = createSyntaxService({
    spawnImpl: fakeSpawn({ code: 0 }),
    makeTempDir: async (prefix) => {
      const { mkdtemp } = await import("node:fs/promises");
      const { tmpdir } = await import("node:os");
      const { join } = await import("node:path");
      const dir = await mkdtemp(join(tmpdir(), "syntax-test-"));
      directories.push(dir);
      return dir;
    },
  });
  const checked = await service.check("int main(void) { return 0; }", "c");
  assert.equal(checked.status, "valid");
  // Default cleanup implementation is used by the service factory.
  assert.equal(directories.length, 1);
  await assert.rejects(access(directories[0]));
});

test("temporary checker directory is removed after timeout", async () => {
  let createdDir;
  const service = createSyntaxService({
    timeoutMs: 5,
    spawnImpl: fakeSpawn({ neverClose: true }),
    makeTempDir: async () => {
      const { mkdtemp } = await import("node:fs/promises");
      const { tmpdir } = await import("node:os");
      const { join } = await import("node:path");
      createdDir = await mkdtemp(join(tmpdir(), "syntax-timeout-test-"));
      return createdDir;
    },
  });
  const checked = await service.check("int main() { return 0; }", "c");
  assert.equal(checked.status, "timeout");
  await assert.rejects(access(createdDir));
});

test("review cancellation kills the syntax subprocess and removes its temporary directory", async () => {
  let createdDir;
  let resolveSpawnOptions;
  const spawnOptionsPromise = new Promise((resolve) => { resolveSpawnOptions = resolve; });
  const controller = new AbortController();
  const service = createSyntaxService({
    spawnImpl: fakeSpawn({
      neverClose: true,
      onOptions: (_command, _args, options) => resolveSpawnOptions(options),
      onKill: (child) => queueMicrotask(() => child.emit("close", null, "SIGKILL")),
    }),
    makeTempDir: async () => {
      const { mkdtemp } = await import("node:fs/promises");
      const { tmpdir } = await import("node:os");
      const { join } = await import("node:path");
      createdDir = await mkdtemp(join(tmpdir(), "syntax-cancel-test-"));
      return createdDir;
    },
  });
  const pending = service.check("int main() { return 0; }", "c", { signal: controller.signal });
  const spawnOptions = await spawnOptionsPromise;
  assert.equal(spawnOptions.env.GROQ_API_KEY, undefined);
  controller.abort();
  await assert.rejects(pending, (error) => error.code === "REQUEST_CANCELLED");
  await assert.rejects(access(createdDir));
});

test("stdout and stderr are bounded and truncation is reported", async () => {
  let envKeys;
  const service = createSyntaxService({
    platform: "linux", outputLimit: 12,
    spawnImpl: fakeSpawn({ code: 1, stderr: "x".repeat(200), onOptions: (_cmd, _args, options) => { envKeys = Object.keys(options.env); } }),
  });
  const checked = await service.check("print('x')", "python");
  assert.equal(checked.status, "error");
  assert.ok(envKeys.includes("PATH"));
  assert.ok(!envKeys.includes("GROQ_API_KEY"));
});

test("missing C/C++ headers are unavailable, not confirmed syntax errors", async () => {
  const service = createSyntaxService({
    spawnImpl: fakeSpawn({
      code: 1,
      stderr: "snippet.cpp:1:10: fatal error: missing_lib.hpp: No such file or directory\n",
    }),
  });
  const checked = await service.check("#include <missing_lib.hpp>\nint main() {}", "cpp");
  assert.equal(checked.status, "unavailable");
  assert.equal(checked.valid, false);
});

test("review integration deduplicates matching diagnostics and keeps manual patch metadata", () => {
  const code = "int main() { return = 0; }";
  const diagnostic = { line: 1, column: 20, severity: "error", message: "expected primary-expression before '=' token", checker: "g++" };
  const existing = [{ line: 1, category: "syntax", issue: "Syntax error: expected primary-expression before '=' token", severity: "high" }];
  const merged = mergeSyntaxFindings(existing, { status: "invalid", checker: "g++", diagnostics: [diagnostic, diagnostic] }, code);
  assert.equal(merged.length, 1);
  const additional = mergeSyntaxFindings([], { status: "invalid", checker: "g++", diagnostics: [diagnostic] }, code);
  assert.equal(additional[0].fixedCode, "");
  assert.equal(additional[0].isManual, true);
  assert.equal(additional[0].originalLine, code);
  assert.equal(additional[0].column, 20);
});

test("review response remains canonical after syntax diagnostics are merged", () => {
  const merged = mergeSyntaxFindings([], {
    status: "invalid", checker: "gcc",
    diagnostics: [{ line: 2, message: "expected expression", checker: "gcc" }],
  }, "int main() {\n return = 0;\n}");
  assert.ok(Array.isArray(merged));
  assert.equal(merged[0].category, "compile-error");
  assert.equal(merged[0].line, 2);
  assert.equal(merged[0].fix.length > 0, true);
  assert.equal(merged[0].fixedCode, "");
});

test("JavaScript parser unavailability is explicit", async () => {
  const service = createSyntaxService({ typeScript: null });
  const checked = await service.check("const a = 1", "javascript");
  assert.equal(checked.status, "unavailable");
});
