import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { validate } from "../scripts/validate_cuebook_plugin.mjs";

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPOSITORY_ROOT = path.resolve(PLUGIN_ROOT, "..", "..");

function withIsolatedRepo(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cuebook-plugin-validate-"));
  try {
    for (const rel of [
      "plugins/cuebook",
      "plugins/runtime/cuebook",
      ".agents/plugins",
      ".claude-plugin",
    ]) {
      const src = path.join(REPOSITORY_ROOT, rel);
      const dst = path.join(root, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.cpSync(src, dst, { recursive: true });
    }
    return fn({
      repositoryRoot: root,
      pluginRoot: path.join(root, "plugins", "cuebook"),
      runtimeRoot: path.join(root, "plugins", "runtime", "cuebook"),
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function codes(result) {
  return new Set(result.errors.map((err) => err.code));
}

test("canonical Cuebook OpenCLI plugin passes all validation gates", () => {
  const result = validate(PLUGIN_ROOT);
  assert.equal(result.valid, true, JSON.stringify(result.errors, null, 2));
  assert.equal(result.stats.skill_count, 5);
  assert.equal(result.stats.public_skill_count, 5);
  assert.equal(result.stats.catalog_endpoint, "/api/v1/cli/catalog");
  assert.equal(result.stats.platform_guide_count, 6);
  assert.ok(result.stats.public_metadata_bytes > 0 && result.stats.public_metadata_bytes < 6000);

  const contract = JSON.parse(
    fs.readFileSync(path.join(PLUGIN_ROOT, "assets", "opencli-contract-v1.json"), "utf8"),
  );
  assert.equal(contract.catalog.endpoint, "/api/v1/cli/catalog");
  assert.equal(contract.catalog.public, true);
  assert.equal(contract.write_gate.confirmation_exit_code, 10);
  assert.equal(contract.write_gate.confirmation_flag, "--yes");
  assert.equal(contract.methods, undefined);
  assert.equal(contract.domains, undefined);
  assert.equal(contract.scopes, undefined);

  const querySkill = fs.readFileSync(
    path.join(PLUGIN_ROOT, "skills", "query-cuebook", "SKILL.md"),
    "utf8",
  );
  for (const token of [
    "/api/v1/cli/catalog",
    "cbk schema --json",
    "cbk tools list --json",
    "X-Cuebook-Schema-Version",
    "exit 10",
  ]) {
    assert.ok(querySkill.includes(token), `query-cuebook SKILL.md missing ${token}`);
  }
  assert.equal(
    fs.existsSync(path.join(PLUGIN_ROOT, "skills", "query-cuebook", "references", "opencli-command-reference.md")),
    false,
  );
});

test("rejects reintroduction of retired .mcp.json or mcpServers fields", () => {
  withIsolatedRepo(({ pluginRoot, runtimeRoot, repositoryRoot }) => {
    fs.writeFileSync(path.join(runtimeRoot, ".mcp.json"), "{}\n");
    const codexPath = path.join(runtimeRoot, ".codex-plugin", "plugin.json");
    const codex = JSON.parse(fs.readFileSync(codexPath, "utf8"));
    codex.mcpServers = "./.mcp.json";
    fs.writeFileSync(codexPath, `${JSON.stringify(codex, null, 2)}\n`);

    const result = validate(pluginRoot, { repositoryRoot, runtimeRoot });
    assert.equal(result.valid, false);
    assert.ok(codes(result).has("RETIRED_MCP_CONFIG"));
    assert.ok(codes(result).has("PLUGIN_RETIRED_MCP_FIELD"));
  });
});

test("rejects retired remote-MCP-only platform guides", () => {
  withIsolatedRepo(({ pluginRoot, runtimeRoot, repositoryRoot }) => {
    fs.writeFileSync(
      path.join(pluginRoot, "platforms", "chatgpt.md"),
      "# Retired\n\n**Live status:** Retired.\n",
    );
    const result = validate(pluginRoot, { repositoryRoot, runtimeRoot });
    assert.equal(result.valid, false);
    assert.ok(codes(result).has("RETIRED_MCP_PLATFORM_DOC"));
    assert.ok(codes(result).has("PLATFORM_DOC_SET"));
  });
});

test("enforces dynamic /api/v1/cli/catalog discovery contract and rejects static method tables", () => {
  withIsolatedRepo(({ pluginRoot, runtimeRoot, repositoryRoot }) => {
    const contractPath = path.join(pluginRoot, "assets", "opencli-contract-v1.json");
    const contract = JSON.parse(fs.readFileSync(contractPath, "utf8"));
    contract.catalog.endpoint = "/api/v1/cli/wrong";
    contract.write_gate.confirmation_exit_code = 1;
    contract.methods = [{ id: "market.quotes.get" }];
    fs.writeFileSync(contractPath, `${JSON.stringify(contract, null, 2)}\n`);

    const result = validate(pluginRoot, { repositoryRoot, runtimeRoot });
    assert.equal(result.valid, false);
    assert.ok(codes(result).has("OPENCLI_CATALOG_ENDPOINT"));
    assert.ok(codes(result).has("OPENCLI_WRITE_GATE"));
    assert.ok(codes(result).has("OPENCLI_NO_STATIC_CATALOG"));
  });
});

test("enforces readiness, dynamic catalog contract, comma-array syntax, formType 8-K, retired command block, and workflow contracts across all five public Skills", () => {
  withIsolatedRepo(({ pluginRoot, runtimeRoot, repositoryRoot }) => {
    const querySkill = path.join(pluginRoot, "skills", "query-cuebook", "SKILL.md");
    fs.writeFileSync(
      querySkill,
      `${fs.readFileSync(querySkill, "utf8")
        .replaceAll("--server <web_origin>", "")
        .replaceAll("/api/v1/cli/catalog", "/wrong/catalog")}\ncbk calendar upcoming --types earnings ipo_lockup --json\ncbk filings scan NVDA --json\n`,
    );
    const morningSkill = path.join(pluginRoot, "skills", "morning-desk-brief", "SKILL.md");
    fs.appendFileSync(morningSkill, "\ncbk filings list NVDA --kind 8-K --json\n");
    const variantSkill = path.join(pluginRoot, "skills", "variant-hunter", "SKILL.md");
    fs.writeFileSync(
      variantSkill,
      `${fs.readFileSync(variantSkill, "utf8").replaceAll("cbk filings list", "filings preview")}\ncbk filings risk-diff NVDA --json\n`,
    );

    const result = validate(pluginRoot, { repositoryRoot, runtimeRoot });
    assert.equal(result.valid, false);
    assert.ok(codes(result).has("SKILL_READINESS_CONTRACT"));
    assert.ok(codes(result).has("QUERY_CUEBOOK_CONTRACT"));
    assert.ok(codes(result).has("QUERY_CUEBOOK_NO_STATIC_ENDPOINTS"));
    assert.ok(codes(result).has("SPACE_SEPARATED_STRING_ARRAY"));
    assert.ok(codes(result).has("INVALID_FILINGS_KIND_FLAG"));
    assert.ok(codes(result).has("RETIRED_CLI_COMMAND"));
    assert.ok(codes(result).has("VARIANT_HUNTER_CONTRACT"));
  });
});
