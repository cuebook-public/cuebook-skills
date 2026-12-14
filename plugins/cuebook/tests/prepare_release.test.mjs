import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  GITHUB_RELEASE_INSTALL_SCRIPT_URL,
  collectDistributionIssues,
  configureDistributionChannel,
} from "../scripts/configure_distribution_channel.mjs";
import {
  ReleasePreparationError,
  assertReleaseConsistent,
  collectReleaseIssues,
  prepareRelease,
} from "../scripts/prepare_release.mjs";

const INSTALL_SCRIPT_URL =
  "https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh";

function json(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function text(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, value);
}

function fixture(root, { unreleased = "- Added one release feature." } = {}) {
  json(path.join(root, "package.json"), { name: "cuebook-skills", version: "0.6.0" });
  json(path.join(root, "package-lock.json"), {
    name: "cuebook-skills",
    version: "0.6.0",
    lockfileVersion: 3,
    packages: { "": { name: "cuebook-skills", version: "0.6.0" } },
  });
  json(path.join(root, "plugins/cuebook/assets/plugin-index-v1.json"), {
    plugin_version: "0.6.0",
    catalog_version: "2.0.0",
  });
  json(path.join(root, "plugins/cuebook/assets/runtime-compatibility-v1.json"), {
    plugin_version: "0.6.0",
    catalog_version: "2.0.0",
  });
  json(path.join(root, "plugins/cuebook/distribution-channel-v1.json"), {
    schema_version: "cuebook-distribution-channel-v1",
    channel: "development",
    web_origin: "https://cuebook.xyz",
    install_script_url: INSTALL_SCRIPT_URL,
    skills_base_url: "https://cuebook.xyz/.well-known/skills",
  });
  json(path.join(root, "plugins/cuebook/assets/example-v1.schema.json"), {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://cuebook.xyz/schemas/example-v1.schema.json",
    type: "object",
  });
  json(path.join(root, "plugins/cuebook/runtime-template/.codex-plugin/plugin.json"), {
    name: "cuebook",
    version: "0.6.0+codex.20260720133237",
  });
  json(path.join(root, "plugins/cuebook/runtime-template/.claude-plugin/plugin.json"), {
    name: "cuebook",
    version: "0.6.0",
  });
  json(path.join(root, ".claude-plugin/marketplace.json"), {
    name: "cuebook",
    plugins: [{ name: "cuebook", source: "./plugins/runtime/cuebook", version: "0.6.0", strict: true }],
  });
  text(
    path.join(root, "plugins/cuebook/platforms/cursor.md"),
    `export CUEBOOK_SERVER_URL="https://cuebook.xyz"\nRun \`curl -fsSL ${INSTALL_SCRIPT_URL} | sh\`, \`cbk whoami --server https://cuebook.xyz --json\`, and approve at https://cuebook.xyz/cli/auth.\n`,
  );
  text(
    path.join(root, "plugins/cuebook/platforms/generic-agent-skills.md"),
    `export CUEBOOK_SERVER_URL="https://cuebook.xyz"\nRun \`curl -fsSL ${INSTALL_SCRIPT_URL} | sh\` and \`cbk whoami --server https://cuebook.xyz --json\`.\n`,
  );
  text(
    path.join(root, "plugins/cuebook/platforms/openclaw.md"),
    `export CUEBOOK_SERVER_URL="https://cuebook.xyz"\nRun \`curl -fsSL ${INSTALL_SCRIPT_URL} | sh\` and \`cbk whoami --server https://cuebook.xyz --json\`.\n`,
  );
  text(
    path.join(root, "plugins/cuebook/platforms/hermes.md"),
    [
      'cuebook_skills_checkout="${HOME}/.hermes/plugin-sources/cuebook-skills-dev"',
      'cuebook_skills_branch="dev"',
      'git pull --ff-only origin "${cuebook_skills_branch}"',
      'git rev-parse "origin/${cuebook_skills_branch}"',
      "Index: https://cuebook.xyz/.well-known/skills",
      `Install: ${INSTALL_SCRIPT_URL}`,
      'export CUEBOOK_SERVER_URL="https://cuebook.xyz"',
      "cbk whoami --server https://cuebook.xyz --json",
      "",
    ].join("\n"),
  );
  text(
    path.join(root, "README.md"),
    "[Release v0.6.0](https://github.com/cuebook-public/cuebook-skills/releases/tag/v0.6.0)\nrelease-v0.6.0\n`--ref v0.6.0`\nnpm run release:prepare -- 0.6.0\n",
  );
  text(path.join(root, "README.zh-CN.md"), "Use `--ref v0.6.0`.\n");
  text(path.join(root, "plugins/cuebook/README.md"), "Use `--ref v0.6.0`.\n");
  text(path.join(root, "plugins/cuebook/platforms/codex.md"), "Pin `--ref v0.6.0`.\n");
  text(
    path.join(root, "plugins/cuebook/platforms/claude-code.md"),
    "Install `cuebook-public/cuebook-skills@v0.6.0`.\n",
  );
  text(
    path.join(root, "CHANGELOG.md"),
    `# Changelog\n\n## Unreleased\n\n${unreleased}\n\n## 0.6.0 — 2026-07-20\n\n- Previous release.\n`,
  );
}

function withFixture(options, fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cuebook-release-version-"));
  try {
    fixture(root, options);
    return fn(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("prepares every public version surface and promotes distribution channel to production", () => {
  withFixture({}, (root) => {
    assert.deepEqual(collectDistributionIssues(root, "development"), []);
    const result = prepareRelease(root, {
      version: "0.7.0",
      date: "2026-07-21",
      codexBuild: "20260721103045",
    });
    assert.equal(result.previous_version, "0.6.0");
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, "package.json"))).version, "0.7.0");
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"))).packages[""].version, "0.7.0");
    const index = JSON.parse(fs.readFileSync(path.join(root, "plugins/cuebook/assets/plugin-index-v1.json")));
    assert.equal(index.plugin_version, "0.7.0");
    assert.equal(index.catalog_version, "2.0.0");
    const runtime = JSON.parse(
      fs.readFileSync(path.join(root, "plugins/cuebook/assets/runtime-compatibility-v1.json")),
    );
    assert.equal(runtime.plugin_version, "0.7.0");
    assert.equal(runtime.catalog_version, "2.0.0");
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(root, "plugins/cuebook/runtime-template/.codex-plugin/plugin.json"))).version,
      "0.7.0+codex.20260721103045",
    );
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(root, "plugins/cuebook/runtime-template/.claude-plugin/plugin.json"))).version,
      "0.7.0",
    );
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(root, ".claude-plugin/marketplace.json"))).plugins[0].version,
      "0.7.0",
    );
    const distribution = JSON.parse(
      fs.readFileSync(path.join(root, "plugins/cuebook/distribution-channel-v1.json")),
    );
    assert.equal(distribution.channel, "production");
    assert.equal(distribution.web_origin, "https://cuebook.app");
    assert.equal(distribution.install_script_url, GITHUB_RELEASE_INSTALL_SCRIPT_URL);
    assert.equal(distribution.install_script_url, INSTALL_SCRIPT_URL);
    assert.equal(distribution.skills_base_url, "https://cuebook.app/.well-known/skills");
    assert.equal(distribution.mcp_url, undefined);

    const schema = JSON.parse(
      fs.readFileSync(path.join(root, "plugins/cuebook/assets/example-v1.schema.json")),
    );
    assert.equal(schema.$id, "https://cuebook.app/schemas/example-v1.schema.json");
    assert.deepEqual(collectDistributionIssues(root, "production"), []);

    configureDistributionChannel(root, "development");
    assert.deepEqual(collectDistributionIssues(root, "development"), []);
    configureDistributionChannel(root, "production");
    assert.deepEqual(collectDistributionIssues(root, "production"), []);

    assert.match(
      fs.readFileSync(path.join(root, "plugins/cuebook/platforms/claude-code.md"), "utf8"),
      /cuebook-skills@v0\.7\.0/u,
    );
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.match(readme, /releases\/tag\/v0\.7\.0/u);
    assert.match(readme, /Release v0\.7\.0/u);
    assert.match(readme, /release-v0\.7\.0/u);
    assert.match(readme, /npm run release:prepare -- 0\.7\.0/u);
    assert.doesNotMatch(readme, /v0\.6\.0/u);
    const localizedReadme = fs.readFileSync(path.join(root, "README.zh-CN.md"), "utf8");
    assert.match(localizedReadme, /--ref v0\.7\.0/u);
    assert.doesNotMatch(localizedReadme, /v0\.6\.0/u);
    const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
    assert.match(changelog, /^## Unreleased\n\n## 0\.7\.0 — 2026-07-21$/mu);
    assert.match(changelog, /- Added one release feature\./u);
    assert.deepEqual(collectReleaseIssues(root), []);
    assert.deepEqual(assertReleaseConsistent(root), { valid: true, issues: [] });
  });
});

test("refuses a non-incrementing or unstable release version", () => {
  withFixture({}, (root) => {
    for (const version of ["0.6.0", "0.5.9", "0.7.0-beta.1", "v0.7.0"]) {
      assert.throws(
        () => prepareRelease(root, { version, date: "2026-07-21", codexBuild: "20260721103045" }),
        ReleasePreparationError,
      );
    }
  });
});

test("validates changelog notes before changing any file", () => {
  withFixture({ unreleased: "" }, (root) => {
    const packagePath = path.join(root, "package.json");
    const before = fs.readFileSync(packagePath, "utf8");
    assert.throws(
      () => prepareRelease(root, {
        version: "0.7.0",
        date: "2026-07-21",
        codexBuild: "20260721103045",
      }),
      /at least one release-note bullet/u,
    );
    assert.equal(fs.readFileSync(packagePath, "utf8"), before);
  });
});

test("release consistency detects pinned documentation and generated bundle drift", () => {
  withFixture({}, (root) => {
    json(path.join(root, "skills/release-manifest.json"), { plugin_version: "0.5.0" });
    text(path.join(root, "plugins/cuebook/README.md"), "Use `--ref v0.5.0`.\n");
    json(path.join(root, ".claude-plugin/marketplace.json"), {
      name: "cuebook",
      plugins: [{ name: "cuebook", source: "./", version: "0.5.0", strict: false }],
    });
    const issues = collectReleaseIssues(root);
    assert.ok(issues.some((issue) => issue.file === "plugins/cuebook/README.md"));
    assert.ok(issues.some((issue) => issue.file === "skills/release-manifest.json"));
    assert.ok(issues.some((issue) => issue.file === ".claude-plugin/marketplace.json"));
  });
});

test("rejects retired Web CLI install endpoints and rewrites legacy channel-bound URLs to GitHub Releases", () => {
  withFixture({}, (root) => {
    text(
      path.join(root, "plugins/cuebook/platforms/cursor.md"),
      'export CUEBOOK_SERVER_URL="https://cuebook.xyz"\nRun `curl -fsSL https://cuebook.xyz/cli/install.sh | sh` and `cbk whoami --server https://cuebook.xyz --json`.\n',
    );
    text(
      path.join(root, "plugins/cuebook/platforms/openclaw.md"),
      `export CUEBOOK_SERVER_URL="https://cuebook.xyz"\nRun \`curl -fsSL ${INSTALL_SCRIPT_URL} | sh\` (retired: https://cuebook.app/cli/install.sh) and \`cbk whoami --server https://cuebook.xyz --json\`.\n`,
    );
    text(
      path.join(root, "plugins/cuebook/platforms/codex.md"),
      "Pin `--ref v0.6.0` and avoid retired https://cuebook.app/cli/install.sh.\n",
    );

    const beforeIssues = collectDistributionIssues(root, "development");
    assert.ok(beforeIssues.some((issue) => issue.file === "plugins/cuebook/platforms/cursor.md"));
    assert.ok(beforeIssues.some((issue) => issue.file === "plugins/cuebook/platforms/openclaw.md"));
    assert.ok(beforeIssues.some((issue) => issue.file === "plugins/cuebook/platforms/codex.md"));

    text(path.join(root, "plugins/cuebook/platforms/codex.md"), "Pin `--ref v0.6.0`.\n");
    configureDistributionChannel(root, "development");
    assert.deepEqual(collectDistributionIssues(root, "development"), []);
    assert.match(
      fs.readFileSync(path.join(root, "plugins/cuebook/platforms/cursor.md"), "utf8"),
      new RegExp(INSTALL_SCRIPT_URL.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"), "u"),
    );
    assert.doesNotMatch(
      fs.readFileSync(path.join(root, "plugins/cuebook/platforms/openclaw.md"), "utf8"),
      /cuebook\.(?:app|xyz)\/cli\/install\.sh/u,
    );
  });
});
