import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, parseFrontmatter, skillRefPattern } from "../scripts/build_release_skills.mjs";
import { validateInstance } from "../scripts/validate_json_schema.mjs";

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC_SKILLS = [
  "query-cuebook",
  "variant-hunter",
  "chain-dispersion",
  "morning-desk-brief",
  "portfolio-watch",
];

function withTmpPath(fn) {
  const tmpPath = fs.mkdtempSync(path.join(os.tmpdir(), "cuebook-release-test-"));
  try {
    return fn(tmpPath);
  } finally {
    fs.rmSync(tmpPath, { recursive: true, force: true });
  }
}

function buildRelease(tmpPath) {
  return build(PLUGIN_ROOT, path.join(tmpPath, "release"));
}

function rglobMd(root) {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const target = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(target);
      else if (entry.name.endsWith(".md")) found.push(target);
    }
  };
  walk(root);
  return found;
}

function filesUnder(root) {
  const found = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(target);
      else if (entry.isFile()) {
        found.push(path.relative(root, target).split(path.sep).join("/"));
      }
    }
  };
  walk(root);
  return found.sort();
}

function comparePathComponents(left, right) {
  const leftParts = left.split("/");
  const rightParts = right.split("/");
  for (let index = 0; index < Math.min(leftParts.length, rightParts.length); index += 1) {
    if (leftParts[index] < rightParts[index]) return -1;
    if (leftParts[index] > rightParts[index]) return 1;
  }
  return leftParts.length - rightParts.length;
}

function hermesContentHash(root, comparator) {
  const hash = createHash("sha256");
  for (const relative of filesUnder(root).sort(comparator)) {
    hash.update(relative, "utf8");
    hash.update("\0");
    hash.update(fs.readFileSync(path.join(root, relative)));
  }
  return `sha256:${hash.digest("hex").slice(0, 16)}`;
}

test("builds all five public OpenCLI entrypoints as valid self-contained bundles", () => {
  withTmpPath((tmpPath) => {
    const manifest = buildRelease(tmpPath);
    assert.ok(manifest.valid, JSON.stringify(manifest.errors));
    assert.deepEqual(
      manifest.bundles.map((bundle) => bundle.skill),
      PUBLIC_SKILLS,
    );
    assert.ok(manifest.bundles.every((bundle) => bundle.valid));
    assert.equal(manifest.discovery_budget.public_skill_count, 5);
    assert.equal(manifest.discovery_budget.within_budget, true);
    assert.equal(
      manifest.hermes_well_known_index.schema_version,
      "cuebook-hermes-skills-index-v1",
    );
    assert.equal(manifest.hermes_well_known_index.skill_count, 5);
    assert.ok(manifest.hermes_well_known_index.file_count > 0);

    for (const bundle of manifest.bundles) {
      assert.ok(bundle.plugin_assets.includes("distribution-channel-v1.json"));
      assert.ok(bundle.plugin_assets.includes("runtime-compatibility-v1.json"));
    }
  });
});

test("builds a complete schema-valid Hermes well-known file index", () => {
  withTmpPath((tmpPath) => {
    const manifest = buildRelease(tmpPath);
    const releaseRoot = path.join(tmpPath, "release");
    const index = JSON.parse(fs.readFileSync(path.join(releaseRoot, "index.json"), "utf8"));
    const schema = JSON.parse(fs.readFileSync(
      path.join(PLUGIN_ROOT, "assets", "hermes-skills-index-v1.schema.json"),
      "utf8",
    ));

    assert.deepEqual(validateInstance(index, schema), []);
    assert.equal(index.catalog_version, manifest.catalog_version);
    assert.equal(index.plugin_version, manifest.plugin_version);
    assert.deepEqual(
      index.skills.map((skill) => skill.name),
      PUBLIC_SKILLS,
    );
    assert.equal(
      manifest.hermes_well_known_index.file_count,
      index.skills.reduce((sum, skill) => sum + skill.files.length, 0),
    );
    for (const skill of index.skills) {
      const bundle = manifest.bundles.find((candidate) => candidate.skill === skill.name);
      const bundleRoot = path.join(releaseRoot, skill.name);
      assert.ok(skill.description.length > 0, skill.name);
      assert.deepEqual(skill.files, filesUnder(bundleRoot), skill.name);
      assert.ok(skill.files.includes("SKILL.md"), skill.name);
      assert.ok(skill.files.includes("assets/plugin/distribution-channel-v1.json"), skill.name);
      assert.ok(skill.files.includes("assets/plugin/runtime-compatibility-v1.json"), skill.name);
      assert.equal(skill.content_sha256, bundle.content_sha256, skill.name);
      for (const relativePath of skill.files) {
        const content = fs.readFileSync(path.join(bundleRoot, relativePath));
        assert.doesNotThrow(
          () => new TextDecoder("utf-8", { fatal: true }).decode(content),
          `${skill.name}/${relativePath}`,
        );
      }
    }
  });
});

test("Hermes well-known index schema rejects incomplete and unsafe entries", () => {
  const schema = JSON.parse(fs.readFileSync(
    path.join(PLUGIN_ROOT, "assets", "hermes-skills-index-v1.schema.json"),
    "utf8",
  ));
  const invalid = {
    schema_version: "cuebook-hermes-skills-index-v1",
    catalog_version: "2.0.0",
    plugin_version: "0.9.23",
    skills: [{
      name: "demo",
      description: "Demo",
      files: ["SKILL.md", "../escape"],
    }],
  };
  const errors = validateInstance(invalid, schema);
  assert.ok(errors.some((error) => error.code === "SCHEMA_REQUIRED"));
  assert.ok(errors.some((error) => error.code === "SCHEMA_PATTERN"));
});

test("release discovery exposes exactly five root Skills and rewrites plugin-level paths", () => {
  withTmpPath((tmpPath) => {
    const manifest = buildRelease(tmpPath);
    const releaseRoot = path.join(tmpPath, "release");
    const skillDocs = rglobMd(releaseRoot)
      .filter((candidate) => path.basename(candidate) === "SKILL.md")
      .map((candidate) => path.relative(releaseRoot, candidate))
      .sort();
    assert.deepEqual(skillDocs, [
      "chain-dispersion/SKILL.md",
      "morning-desk-brief/SKILL.md",
      "portfolio-watch/SKILL.md",
      "query-cuebook/SKILL.md",
      "variant-hunter/SKILL.md",
    ]);

    const skillNames = new Set(PUBLIC_SKILLS);
    const pattern = skillRefPattern(skillNames);
    for (const bundle of manifest.bundles) {
      const bundleRoot = path.join(releaseRoot, bundle.skill);
      for (const md of rglobMd(bundleRoot)) {
        const text = fs.readFileSync(md, "utf-8");
        assert.ok(!/\.\.\/\.\.\/assets\/(?!plugin\/)/.test(text), md);
        assert.ok(!/\.\.\/\.\.\/distribution-channel-v1\.json/u.test(text), md);
        assert.ok(text.search(pattern) === -1, md);
        assert.ok(!/SKILL\.md\/(?:assets|references|scripts)\//u.test(text), md);
      }
    }
  });
});

test("release bundles keep Hermes install and update hashes symmetric", () => {
  withTmpPath((tmpPath) => {
    const manifest = buildRelease(tmpPath);
    for (const bundle of manifest.bundles) {
      const bundleRoot = path.join(tmpPath, "release", bundle.skill);
      const bundleOrderHash = hermesContentHash(bundleRoot);
      const installedPathOrderHash = hermesContentHash(bundleRoot, comparePathComponents);
      assert.equal(bundleOrderHash, installedPathOrderHash, bundle.skill);
    }
  });
});

test("builder vendors internal module closures and shared schema helpers when present", () => {
  withTmpPath((tmpPath) => {
    const pluginCopy = path.join(tmpPath, "plugin-copy");
    fs.cpSync(PLUGIN_ROOT, pluginCopy, { recursive: true });
    const helperDir = path.join(pluginCopy, "skills", "internal-helper");
    fs.mkdirSync(path.join(helperDir, "scripts"), { recursive: true });
    fs.writeFileSync(
      path.join(helperDir, "SKILL.md"),
      "---\nname: internal-helper\ndescription: Internal helper.\n---\n\n# Helper\n\nRun `scripts/check.mjs`.\n",
    );
    fs.writeFileSync(
      path.join(helperDir, "scripts", "check.mjs"),
      'import { validateInstance } from "../../../scripts/validate_json_schema.mjs";\nconsole.log(typeof validateInstance);\n',
    );
    fs.appendFileSync(
      path.join(pluginCopy, "skills", "query-cuebook", "SKILL.md"),
      "\nOptional internal delegate: $internal-helper.\n",
    );

    const outDir = path.join(tmpPath, "out");
    const manifest = build(pluginCopy, outDir);
    assert.ok(manifest.valid, JSON.stringify(manifest.errors));
    const queryBundle = manifest.bundles.find((b) => b.skill === "query-cuebook");
    assert.equal(queryBundle.bundled_internal_modules, 1);
    const vendoredScript = path.join(
      outDir,
      "query-cuebook",
      "references",
      "modules",
      "internal-helper",
      "scripts",
      "check.mjs",
    );
    assert.ok(fs.existsSync(vendoredScript));
    const run = spawnSync(process.execPath, [vendoredScript], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout.trim(), "function");
  });
});

test("bundle frontmatter follows Agent Skills spec", () => {
  withTmpPath((tmpPath) => {
    buildRelease(tmpPath);
    for (const name of PUBLIC_SKILLS) {
      const front = parseFrontmatter(path.join(tmpPath, "release", name, "SKILL.md"));
      assert.equal(front.name, name);
      assert.ok(front.description.length >= 1 && front.description.length <= 1024);
      assert.ok(front.license);
      assert.ok(front.compatibility);
    }
  });
});
