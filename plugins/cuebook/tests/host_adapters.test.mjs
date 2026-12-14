import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPOSITORY_ROOT = path.resolve(PLUGIN_ROOT, "..", "..");
const RUNTIME_ROOT = path.join(REPOSITORY_ROOT, "plugins", "runtime", "cuebook");
const PLATFORM_ROOT = path.join(PLUGIN_ROOT, "platforms");
const PUBLIC_SKILLS = [
  "chain-dispersion",
  "morning-desk-brief",
  "portfolio-watch",
  "query-cuebook",
  "variant-hunter",
];
const HERMES_CHECKOUTS = {
  development: { branch: "dev", directory: "cuebook-skills-dev" },
  production: { branch: "main", directory: "cuebook-skills-main" },
};

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

function readPlatform(name) {
  return fs.readFileSync(path.join(PLATFORM_ROOT, name), "utf-8");
}

test("Codex, Claude, and OpenClaw share one sanitized OpenCLI runtime root with zero MCP files", () => {
  const codexManifest = loadJson(
    path.join(RUNTIME_ROOT, ".codex-plugin", "plugin.json"),
  );
  const claudeManifest = loadJson(
    path.join(RUNTIME_ROOT, ".claude-plugin", "plugin.json"),
  );
  const distributionChannel = loadJson(
    path.join(PLUGIN_ROOT, "distribution-channel-v1.json"),
  );
  const runtimeDistribution = loadJson(
    path.join(RUNTIME_ROOT, "distribution-channel-v1.json"),
  );
  const skillDirs = fs.readdirSync(path.join(RUNTIME_ROOT, "skills"), {
    withFileTypes: true,
  })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  assert.equal(codexManifest.name, "cuebook");
  assert.equal(claudeManifest.name, "cuebook");
  assert.equal(codexManifest.skills, "./skills/");
  assert.equal(claudeManifest.skills, "./skills/");
  assert.equal(codexManifest.mcpServers, undefined);
  assert.equal(claudeManifest.mcpServers, undefined);
  assert.equal(fs.existsSync(path.join(RUNTIME_ROOT, ".mcp.json")), false);
  assert.deepEqual(runtimeDistribution, distributionChannel);
  assert.deepEqual(skillDirs, PUBLIC_SKILLS);

  for (const skillName of PUBLIC_SKILLS) {
    assert.ok(
      fs.existsSync(path.join(RUNTIME_ROOT, "skills", skillName, "SKILL.md")),
      skillName,
    );
    assert.deepEqual(
      loadJson(
        path.join(
          RUNTIME_ROOT,
          "skills",
          skillName,
          "assets",
          "plugin",
          "distribution-channel-v1.json",
        ),
      ),
      distributionChannel,
    );
  }
});

test("OpenClaw adapter documents the five-Skill OpenCLI bundle without remote MCP overrides", () => {
  const guide = readPlatform("openclaw.md");
  const distribution = loadJson(path.join(PLUGIN_ROOT, "distribution-channel-v1.json"));

  assert.match(guide, /exposing five Agent Skills powered by the Cuebook CLI/u);
  assert.match(
    guide,
    /openclaw plugins install cuebook[\s\\]+--marketplace cuebook-public\/cuebook-skills/u,
  );
  assert.match(guide, /resolves to `\.\/plugins\/runtime\/cuebook`/u);
  assert.match(guide, /openclaw gateway restart/u);
  assert.ok(guide.includes(distribution.install_script_url));
  assert.ok(guide.includes(`cbk auth login --no-wait --server ${distribution.web_origin} --json`));
  assert.ok(guide.includes(`cbk auth login --complete --server ${distribution.web_origin} --json`));
});

test("Hermes adapter installs and updates all five public Skills via verified well-known index", () => {
  const guide = readPlatform("hermes.md");
  const distribution = loadJson(path.join(PLUGIN_ROOT, "distribution-channel-v1.json"));
  const checkout = HERMES_CHECKOUTS[distribution.channel];
  const installer = path.join(REPOSITORY_ROOT, "plugins", "hermes", "install_cuebook_skills.py");

  assert.ok(checkout, distribution.channel);
  assert.ok(fs.existsSync(installer));
  assert.equal(
    fs.existsSync(path.join(REPOSITORY_ROOT, "plugins", "hermes", "cuebook-auth")),
    false,
  );
  assert.match(guide, /\*\*Surface:\*\* Five verified well-known Agent Skill bundles/u);
  for (const skillName of PUBLIC_SKILLS) {
    assert.ok(guide.includes(`hermes skills update ${skillName}`), skillName);
    assert.ok(
      fs.existsSync(path.join(REPOSITORY_ROOT, "skills", skillName, "SKILL.md")),
      skillName,
    );
  }
  assert.ok(guide.includes(distribution.skills_base_url));
  assert.ok(guide.includes(distribution.install_script_url));
  assert.ok(guide.includes(`cuebook_skills_branch="${checkout.branch}"`));
  assert.match(guide, /pull --ff-only origin "\$\{cuebook_skills_branch\}"/u);
  assert.match(guide, /rev-parse "origin\/\$\{cuebook_skills_branch\}"/u);
  assert.match(guide, /--migrate-official-channel/u);
  assert.ok(guide.includes(`cbk auth login --no-wait --server ${distribution.web_origin} --json`));
  assert.ok(guide.includes(`cbk auth login --complete --server ${distribution.web_origin} --json`));
});

test("installation entrypoint and platform matrix govern the six supported Agent Skills + CLI hosts", () => {
  const install = fs.readFileSync(path.join(PLUGIN_ROOT, "INSTALL.md"), "utf-8");
  const matrix = readPlatform("README.md");

  assert.match(install, /exactly five public\s+Skills/u);
  assert.match(install, /explicit user\s+confirmation/u);
  assert.match(install, /package_inventory_defect/u);
  assert.match(install, /Live verification gate \(maintainers only\)/u);
  assert.match(matrix, /exactly five self-contained Agent Skills/u);
  assert.match(
    matrix,
    /https:\/\/github\.com\/cuebook-public\/cuebook-cli\/releases\/latest\/download\/install\.sh/u,
  );
  assert.doesNotMatch(matrix, /https:\/\/cuebook\.(?:app|xyz)\/cli\/install\.sh/u);
  assert.match(matrix, /distribution-channel-v1\.json/u);
  assert.doesNotMatch(matrix, /cuebook\.xyz/u);
});
