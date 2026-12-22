import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN_ROOT = path.resolve(SKILL_ROOT, "..", "..");

test("query-cuebook relies on dynamic /api/v1/cli/catalog discovery with no static CLI endpoint table", () => {
  const contract = JSON.parse(
    fs.readFileSync(path.join(PLUGIN_ROOT, "assets", "opencli-contract-v1.json"), "utf8"),
  );
  const skillBody = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf8");

  assert.equal(contract.catalog?.endpoint, "/api/v1/cli/catalog");
  assert.equal(contract.catalog?.public, true);
  assert.equal(contract.catalog?.schema_version_header, "X-Cuebook-Schema-Version");
  assert.equal(contract.methods, undefined);
  assert.equal(contract.domains, undefined);
  assert.equal(contract.scopes, undefined);

  assert.equal(
    fs.existsSync(path.join(SKILL_ROOT, "references", "opencli-command-reference.md")),
    false,
    "Static references/opencli-command-reference.md should be removed in favor of /api/v1/cli/catalog",
  );

  for (const requiredToken of [
    "/api/v1/cli/catalog",
    "cbk schema --json",
    "cbk tools list --json",
    "X-Cuebook-Schema-Version",
    "exit 10",
    "--yes",
  ]) {
    assert.ok(skillBody.includes(requiredToken), `query-cuebook SKILL.md missing ${requiredToken}`);
  }

  for (const forbidden of [
    "opencli-command-reference.md",
    "cbk market ",
    "cbk assets ",
    "cbk filings ",
    "cbk smart ",
    "cbk kol ",
    "cbk scout ",
    "cbk pack ",
    "cbk calendar ",
    "cbk me ",
    "cbk watch ",
    "filings.edgar.scan",
    "filings.risks.diff",
    "watch.records.list",
    "watch.item.create",
    "watch.item.stop",
  ]) {
    assert.ok(!skillBody.includes(forbidden), `query-cuebook SKILL.md must not hardcode ${forbidden}`);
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
