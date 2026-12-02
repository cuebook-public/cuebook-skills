import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const TEST_ROOT = path.dirname(fileURLToPath(import.meta.url));
const REPOSITORY_ROOT = path.resolve(TEST_ROOT, "..", "..", "..");

test("Hermes well-known Cuebook Skills installer unit suite passes", () => {
  try {
    const result = spawnSync(
      "python3",
      ["-B", "-m", "unittest", "discover", "-s", "plugins/hermes/tests", "-p", "test_*.py"],
      {
        cwd: REPOSITORY_ROOT,
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  } finally {
    for (const cacheDir of [
      path.join(REPOSITORY_ROOT, "plugins", "hermes", "__pycache__"),
      path.join(REPOSITORY_ROOT, "plugins", "hermes", "tests", "__pycache__"),
    ]) {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    }
  }
});
