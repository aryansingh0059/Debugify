import { spawn } from "child_process";
import { mkdtemp, writeFile, rm } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";

async function testJavac() {
  const code = 'public class TestClass { public static void main(String[] args) { System.out.println(true ? "hi" : 42); } }';
  const match = code.match(/public\s+(?:final\s+|abstract\s+)?(?:class|interface|enum|record)\s+([A-Za-z0-9_]+)/);
  const className = match ? match[1] : "Main";
  const dir = await mkdtemp(join(tmpdir(), "debugify_java_test_"));
  const file = join(dir, className + ".java");
  await writeFile(file, code, "utf8");

  const p = spawn("javac", ["-d", dir, file]);
  let stderr = "";
  p.stderr.on("data", (d) => (stderr += d.toString()));
  p.on("close", async (code) => {
    console.log("Javac exit code for ternary println:", code, "stderr:", stderr);
    await rm(dir, { recursive: true, force: true });
  });
}

testJavac();
