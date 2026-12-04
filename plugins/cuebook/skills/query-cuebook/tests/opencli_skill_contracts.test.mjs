import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN_ROOT = path.resolve(SKILL_ROOT, "..", "..");

test("opencli-command-reference documents every method and scope from opencli-contract-v1.json", () => {
  const contract = JSON.parse(
    fs.readFileSync(path.join(PLUGIN_ROOT, "assets", "opencli-contract-v1.json"), "utf8"),
  );
  const reference = fs.readFileSync(
    path.join(SKILL_ROOT, "references", "opencli-command-reference.md"),
    "utf8",
  );

  for (const scope of contract.scopes) {
    assert.ok(reference.includes(`\`${scope}\``), `Missing scope in reference: ${scope}`);
  }
  for (const method of contract.methods) {
    assert.ok(reference.includes(`\`${method.id}\``), `Missing method id in reference: ${method.id}`);
  }
  for (const retired of [
    "watch:read",
    "watch:write",
    "filings.edgar.scan",
    "filings.risks.diff",
    "watch.plan.compile",
    "watch.records.list",
    "watch.item.create",
    "watch.item.stop",
    "cbk filings scan",
    "cbk filings risk-diff",
    "cbk watch ",
  ]) {
    assert.ok(!reference.includes(retired), `Retired OpenCLI surface remains in reference: ${retired}`);
  }
});

test("all five public Skills cross-reference valid sibling Skills in neighboring trigger evals", () => {
  const index = JSON.parse(
    fs.readFileSync(path.join(PLUGIN_ROOT, "assets", "plugin-index-v1.json"), "utf8"),
  );
  const validSkills = new Set(index.public_entrypoints);

  for (const skillName of validSkills) {
    const evalData = JSON.parse(
      fs.readFileSync(
        path.join(PLUGIN_ROOT, "skills", skillName, "evals", "trigger_cases.json"),
        "utf8",
      ),
    );
    assert.equal(evalData.skill, skillName);
    for (const item of evalData.neighboring) {
      assert.ok(
        validSkills.has(item.expected_skill) && item.expected_skill !== skillName,
        `${skillName}/${item.id} routes to invalid neighboring skill ${item.expected_skill}`,
      );
    }
  }
});
