import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const serverRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const testDir = join(serverRoot, "tests");
const regressionFiles = readdirSync(testDir)
  .filter((name) => name.endsWith(".test.js") && name !== "acceptance.test.js")
  .sort()
  .map((name) => relative(serverRoot, join(testDir, name)));

if (regressionFiles.length === 0) {
  console.error("No mocked regression test files were found.");
  process.exit(1);
}

const result = spawnSync(process.execPath, ["--test", ...regressionFiles], {
  cwd: serverRoot,
  stdio: "inherit",
  env: process.env,
});
if (result.error) {
  console.error("Could not launch the regression tests.");
  process.exit(1);
}
process.exit(result.status ?? 1);
