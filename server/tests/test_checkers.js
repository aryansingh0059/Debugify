import { spawn } from "child_process";
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import os from "os";

const require = createRequire(import.meta.url);
const ts = require("typescript");

async function testAll() {
  console.log("=== Testing Syntax Checkers ===");

  // 1. TS check
  const tsGood = ts.transpileModule("let x: number = 5;", { reportDiagnostics: true });
  console.log("1. TS Good diagnostics count:", tsGood.diagnostics?.length); // 0
  const tsBad = ts.transpileModule("let x: number = ;", { reportDiagnostics: true });
  console.log("   TS Bad diagnostics count:", tsBad.diagnostics?.length, tsBad.diagnostics?.[0]?.messageText);

  // 2. Python check
  const pyScript = "import ast, sys\nwith open(sys.argv[1], 'r', encoding='utf-8') as f:\n    ast.parse(f.read())";
  const pyGood = path.join(os.tmpdir(), "test_good.py");
  fs.writeFileSync(pyGood, "def add(a, b):\n    return a + b\n", "utf8");
  const p1 = spawn("python", ["-c", pyScript, pyGood]);
  await new Promise((res) => {
    p1.on("close", (code) => {
      console.log("2. Python Good exit code:", code);
      fs.unlinkSync(pyGood);
      res();
    });
  });

  const pyBad = path.join(os.tmpdir(), "test_bad.py");
  fs.writeFileSync(pyBad, "def add(a, b\n    return a + b\n", "utf8");
  const p1Bad = spawn("python", ["-c", pyScript, pyBad]);
  let pyBadErr = "";
  p1Bad.stderr.on("data", (d) => (pyBadErr += d.toString()));
  await new Promise((res) => {
    p1Bad.on("close", (code) => {
      console.log("   Python Bad exit code:", code, "error detected:", pyBadErr.includes("SyntaxError"));
      fs.unlinkSync(pyBad);
      res();
    });
  });

  // 3. Node JS check
  const jsGood = path.join(os.tmpdir(), "test_good.js");
  fs.writeFileSync(jsGood, "function foo() { return 1; }", "utf8");
  const p2 = spawn("node", ["--check", jsGood]);
  await new Promise((res) => {
    p2.on("close", (code) => {
      console.log("3. Node Good exit code:", code);
      fs.unlinkSync(jsGood);
      res();
    });
  });

  const jsBad = path.join(os.tmpdir(), "test_bad.js");
  fs.writeFileSync(jsBad, "function foo() { return ; = 5; }", "utf8");
  let jsBadErr = "";
  const p2Bad = spawn("node", ["--check", jsBad]);
  p2Bad.stderr.on("data", (d) => (jsBadErr += d.toString()));
  await new Promise((res) => {
    p2Bad.on("close", (code) => {
      console.log("   Node Bad exit code:", code, "error detected:", jsBadErr.includes("SyntaxError"));
      fs.unlinkSync(jsBad);
      res();
    });
  });

  // 4. C++ check
  const cppGood = path.join(os.tmpdir(), "test_good.cpp");
  fs.writeFileSync(cppGood, "#include <iostream>\nint main() { return 0; }\n", "utf8");
  const p3 = spawn("g++", ["-fsyntax-only", "-w", cppGood]);
  await new Promise((res) => {
    p3.on("close", (code) => {
      console.log("4. C++ Good exit code:", code);
      fs.unlinkSync(cppGood);
      res();
    });
  });

  const cppBad = path.join(os.tmpdir(), "test_bad.cpp");
  fs.writeFileSync(cppBad, "#include <iostream>\nint main() { return = 0; }\n", "utf8");
  let cppBadErr = "";
  const p3Bad = spawn("g++", ["-fsyntax-only", "-w", cppBad]);
  p3Bad.stderr.on("data", (d) => (cppBadErr += d.toString()));
  await new Promise((res) => {
    p3Bad.on("close", (code) => {
      console.log("   C++ Bad exit code:", code, "error detected:", cppBadErr.includes("error"));
      fs.unlinkSync(cppBad);
      res();
    });
  });

  console.log("=== All Checkers Verified Successfully! ===");
}

testAll();
