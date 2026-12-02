#!/usr/bin/env node
// Build self-contained public skill bundles for generic Agent Skills clients
// and host marketplaces.
//
// Each public entrypoint in `assets/plugin-index-v1.json` (`public_entrypoints`)
// is emitted as one spec-conformant, self-contained Skill directory:
//
// - any transitive `$skill-name` closure is bundled as non-discoverable
//   `references/modules/<name>/MODULE.md` documents beside their resources;
// - referenced plugin assets plus `distribution-channel-v1.json` and
//   `runtime-compatibility-v1.json` are copied to `assets/plugin/` with paths
//   rewritten;
// - `$skill-name` tokens are rewritten to bundle-root-relative module paths;
// - the shared `validate_json_schema.mjs` helper is vendored next to any
//   validator that imports it through the plugin-root scripts directory;
// - the result is checked against the Agent Skills format rules before writing
//   `index.json` and `release-manifest.json`.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { validateInstance } from "./validate_json_schema.mjs";

const ASSET_REF_SOURCE = "\\.\\./\\.\\./assets/([A-Za-z0-9._/-]+)";
const DISTRIBUTION_REF_SOURCE = "\\.\\./\\.\\./distribution-channel-v1\\.json";
const FRONTMATTER_PATTERN = /^---\n([\s\S]*?)\n---\n/;
const MJS_SHIM_IMPORT = "../../../scripts/validate_json_schema.mjs";
const MJS_SHIM_LOCAL = "./validate_json_schema.mjs";
const EXCLUDED_DIR_NAMES = new Set(["__pycache__", ".pytest_cache", "tests"]);
const MODULE_EXCLUDED_DIR_NAMES = new Set([...EXCLUDED_DIR_NAMES, "agents"]);
const MODULE_RESOURCE_DIRS = "references|scripts|templates|assets|evals|tests";

export const PUBLIC_SKILL_LIMIT = 4;
export const PUBLIC_DISCOVERY_BYTE_LIMIT = 6_000;

const HERMES_INDEX_SCHEMA_VERSION = "cuebook-hermes-skills-index-v1";
const HERMES_INDEX_SCHEMA_FILE = "hermes-skills-index-v1.schema.json";

const ALWAYS_BUNDLED_PLUGIN_ASSETS = new Set([
  "runtime-compatibility-v1.json",
]);
const DISTRIBUTION_MANIFEST_FILE = "distribution-channel-v1.json";

export function issue(code, issuePath, message) {
  return { code, path: issuePath, message };
}

function isDir(target) {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function rglob(root, suffix) {
  const found = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const target = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(target);
      else if (entry.name.endsWith(suffix)) found.push(target);
    }
  };
  walk(root);
  return found.sort();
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

function contentSha256(root) {
  const hash = createHash("sha256");
  for (const relative of filesUnder(root)) {
    hash.update(relative, "utf8");
    hash.update("\0");
    hash.update(fs.readFileSync(path.join(root, relative)));
    hash.update("\0");
  }
  return hash.digest("hex");
}

function frontmatterScalar(value) {
  const text = String(value ?? "").trim();
  if (text.startsWith('"') && text.endsWith('"')) return JSON.parse(text);
  if (text.startsWith("'") && text.endsWith("'")) {
    return text.slice(1, -1).replaceAll("''", "'");
  }
  return text;
}

function isSafeBundlePath(relativePath) {
  return (
    typeof relativePath === "string"
    && relativePath.length > 0
    && !relativePath.startsWith("/")
    && !relativePath.includes("\\")
    && relativePath.split("/").every((part) => part.length > 0 && part !== "." && part !== "..")
  );
}

function isUtf8Text(filePath) {
  const content = fs.readFileSync(filePath);
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(content);
    return true;
  } catch {
    return false;
  }
}

export function copySkillDir(source, target) {
  fs.cpSync(source, target, {
    recursive: true,
    dereference: true,
    filter: (src) => (
      !EXCLUDED_DIR_NAMES.has(path.basename(src))
      && !/\.test\.(?:mjs|cjs)$/u.test(path.basename(src))
    ),
  });
}

export function copyModuleResources(source, target) {
  const sourceSkill = path.resolve(source, "SKILL.md");
  fs.cpSync(source, target, {
    recursive: true,
    dereference: true,
    filter: (src) => (
      path.resolve(src) !== sourceSkill
      && !MODULE_EXCLUDED_DIR_NAMES.has(path.basename(src))
      && !/\.test\.(?:mjs|cjs)$/u.test(path.basename(src))
    ),
  });
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function skillRefPattern(skillNames) {
  if (!skillNames.size) return /(?!)/g;
  const alternatives = [...skillNames]
    .sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0))
    .map(escapeRegExp)
    .join("|");
  return new RegExp(`\\$(${alternatives})\\b`, "g");
}

export function skillResourceRefPattern(skillNames) {
  if (!skillNames.size) return /(?!)/g;
  const alternatives = [...skillNames]
    .sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0))
    .map(escapeRegExp)
    .join("|");
  return new RegExp(`\\$(${alternatives})/((?:${MODULE_RESOURCE_DIRS})/[A-Za-z0-9][A-Za-z0-9._/@+%-]*)`, "g");
}

export function findClosure(pluginRoot, entry, skillNames) {
  const pattern = skillRefPattern(skillNames);
  const seen = [];
  const queue = [entry];
  while (queue.length) {
    const current = queue.shift();
    if (seen.includes(current)) continue;
    seen.push(current);
    for (const md of rglob(path.join(pluginRoot, "skills", current), ".md")) {
      for (const match of fs.readFileSync(md, "utf-8").matchAll(pattern)) {
        if (!seen.includes(match[1])) queue.push(match[1]);
      }
    }
    const currentRoot = path.join(pluginRoot, "skills", current);
    const scriptFiles = [
      ...rglob(currentRoot, ".mjs"),
      ...rglob(currentRoot, ".cjs"),
      ...rglob(currentRoot, ".js"),
    ];
    for (const script of scriptFiles) {
      const text = fs.readFileSync(script, "utf-8");
      const importPattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*)["'](\.\.?\/[^"']+)["']/gu;
      for (const match of text.matchAll(importPattern)) {
        const resolved = path.resolve(path.dirname(script), match[1]);
        const relative = path.relative(path.join(pluginRoot, "skills"), resolved);
        const importedSkill = relative.split(path.sep)[0];
        if (skillNames.has(importedSkill) && !seen.includes(importedSkill)) {
          queue.push(importedSkill);
        }
      }
    }
  }
  return seen;
}

export function writeModuleDoc(sourceSkill, target, moduleName) {
  const raw = fs.readFileSync(sourceSkill, "utf-8");
  let body = raw.replace(FRONTMATTER_PATTERN, "").trimStart();
  body = body
    .split("\n")
    .filter((line) => (
      !/`tests\//u.test(line)
      && !/`scripts\/[^`]+\.test\.(?:mjs|cjs)`/u.test(line)
    ))
    .join("\n");
  const localResourcePattern = new RegExp(
    `(?<![/A-Za-z0-9._@+%-])(${MODULE_RESOURCE_DIRS})/`,
    "g",
  );
  body = body.replace(
    localResourcePattern,
    `references/modules/${moduleName}/$1/`,
  );
  const note = [
    "<!-- Generated internal module: not a public Agent Skill. -->",
    `> Module resources are rooted at \`references/modules/${moduleName}/\` from the public Skill directory.`,
    "",
  ].join("\n");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${note}${body}`);
}

const relativeToBundle = (bundleRoot, target) => (
  path.relative(bundleRoot, target).split(path.sep).join("/")
);

export function rewriteMarkdown(md, bundleRoot, skillNames, usedAssets) {
  let text = fs.readFileSync(md, "utf-8");

  text = text.replace(new RegExp(DISTRIBUTION_REF_SOURCE, "g"), () => (
    relativeToBundle(
      bundleRoot,
      path.join(bundleRoot, "assets", "plugin", DISTRIBUTION_MANIFEST_FILE),
    )
  ));
  text = text.replace(new RegExp(ASSET_REF_SOURCE, "g"), (_match, asset) => {
    usedAssets.add(asset);
    return relativeToBundle(bundleRoot, path.join(bundleRoot, "assets", "plugin", asset));
  });
  text = text.replace(skillResourceRefPattern(skillNames), (_match, name, resource) => {
    const moduleRoot = name === path.basename(bundleRoot)
      ? bundleRoot
      : path.join(bundleRoot, "references", "modules", name);
    return relativeToBundle(bundleRoot, path.join(moduleRoot, resource));
  });
  text = text.replace(skillRefPattern(skillNames), (_match, name) => {
    if (name === path.basename(bundleRoot)) {
      return "SKILL.md";
    }
    return relativeToBundle(
      bundleRoot,
      path.join(bundleRoot, "references", "modules", name, "MODULE.md"),
    );
  });
  fs.writeFileSync(md, text);
}

export function vendorSharedValidator(script, sharedHelper) {
  let text = fs.readFileSync(script, "utf-8");
  if (!text.includes(MJS_SHIM_IMPORT)) return false;
  text = text.replaceAll(MJS_SHIM_IMPORT, MJS_SHIM_LOCAL);
  fs.writeFileSync(script, text);
  fs.copyFileSync(sharedHelper, path.join(path.dirname(script), path.basename(sharedHelper)));
  return true;
}

export function rewriteEntrypointSkillImports(script, bundleRoot, skillNames) {
  if (path.dirname(script) !== path.join(bundleRoot, "scripts")) return false;
  let text = fs.readFileSync(script, "utf-8");
  const original = text;
  text = text.replace(/(["'])\.\.\/\.\.\/([a-z0-9]+(?:-[a-z0-9]+)*)\//g, (match, quote, skillName) => {
    if (!skillNames.has(skillName) || skillName === path.basename(bundleRoot)) return match;
    return `${quote}../references/modules/${skillName}/`;
  });
  if (text === original) return false;
  fs.writeFileSync(script, text);
  return true;
}

export function parseFrontmatter(skillMd) {
  const match = fs.readFileSync(skillMd, "utf-8").match(FRONTMATTER_PATTERN);
  if (!match) return {};
  const fields = {};
  for (const line of match[1].split("\n")) {
    if (![" ", "\t", "#"].includes(line.slice(0, 1)) && line.includes(":")) {
      const separator = line.indexOf(":");
      fields[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
    }
  }
  return fields;
}

export function buildHermesIndex(outputDirArg, bundles, metadata, schema, errors = []) {
  const outputDir = path.resolve(outputDirArg);
  const skills = bundles.map((bundle) => {
    const bundleRoot = path.join(outputDir, bundle.skill);
    const files = filesUnder(bundleRoot);
    const frontmatter = parseFrontmatter(path.join(bundleRoot, "SKILL.md"));
    for (const relativePath of files) {
      if (!isSafeBundlePath(relativePath)) {
        errors.push(issue(
          "HERMES_INDEX_FILE_PATH",
          `${bundle.skill}/${relativePath}`,
          "A well-known Skill file path must be a safe portable relative path.",
        ));
      }
      if (!isUtf8Text(path.join(bundleRoot, relativePath))) {
        errors.push(issue(
          "HERMES_INDEX_TEXT_FILE",
          `${bundle.skill}/${relativePath}`,
          "Hermes well-known bundles support UTF-8 text files only.",
        ));
      }
    }
    if (!files.includes("SKILL.md")) {
      errors.push(issue(
        "HERMES_INDEX_SKILL_DOC",
        bundle.skill,
        "Every well-known Skill entry must enumerate its root SKILL.md.",
      ));
    }
    return {
      name: bundle.skill,
      description: frontmatterScalar(frontmatter.description),
      files,
      content_sha256: bundle.content_sha256,
    };
  });
  const index = {
    schema_version: HERMES_INDEX_SCHEMA_VERSION,
    catalog_version: metadata.catalog_version ?? null,
    plugin_version: metadata.plugin_version ?? null,
    skills,
  };
  for (const schemaError of validateInstance(index, schema)) {
    errors.push(issue(
      schemaError.code,
      `index.json:${schemaError.path}`,
      schemaError.message,
    ));
  }
  fs.writeFileSync(
    path.join(outputDir, "index.json"),
    `${JSON.stringify(index, null, 2)}\n`,
  );
  return index;
}

export function checkBundle(bundleRoot, skillNames) {
  const errors = [];
  const bundleName = path.basename(bundleRoot);
  const front = parseFrontmatter(path.join(bundleRoot, "SKILL.md"));
  const name = front.name ?? "";
  const description = front.description ?? "";
  const discoveredSkillDocs = rglob(bundleRoot, "SKILL.md")
    .filter((candidate) => path.basename(candidate) === "SKILL.md");
  if (
    discoveredSkillDocs.length !== 1
    || path.resolve(discoveredSkillDocs[0] ?? "") !== path.resolve(bundleRoot, "SKILL.md")
  ) {
    errors.push(issue(
      "NESTED_SKILL_DISCOVERY",
      bundleName,
      "A public bundle must contain exactly one root SKILL.md; internal capabilities are module documents.",
    ));
  }
  if (name !== bundleName) {
    errors.push(issue("BUNDLE_NAME", `${bundleName}/SKILL.md`, "Frontmatter name must match the bundle directory."));
  }
  if (!/^(?:[a-z0-9]+(?:-[a-z0-9]+)*)$/.test(name || "-")) {
    errors.push(issue("BUNDLE_NAME_FORMAT", `${bundleName}/SKILL.md`, "Name must be lowercase alphanumerics and single hyphens."));
  }
  const descriptionLength = [...description].length;
  if (!(descriptionLength >= 1 && descriptionLength <= 1024)) {
    errors.push(issue("BUNDLE_DESCRIPTION", `${bundleName}/SKILL.md`, "Description must be 1-1024 characters."));
  }
  for (const requiredAsset of [DISTRIBUTION_MANIFEST_FILE, ...ALWAYS_BUNDLED_PLUGIN_ASSETS]) {
    if (!fs.existsSync(path.join(bundleRoot, "assets", "plugin", requiredAsset))) {
      errors.push(issue(
        "MISSING_BUNDLED_ASSET",
        `${bundleName}/assets/plugin/${requiredAsset}`,
        `Every public bundle must carry ${requiredAsset}.`,
      ));
    }
  }
  const refPattern = skillRefPattern(skillNames);
  for (const md of rglob(bundleRoot, ".md")) {
    const rel = path.relative(bundleRoot, md);
    const text = fs.readFileSync(md, "utf-8");
    if (/\.\.\/\.\.\/assets\/(?!plugin\/)/.test(text)) {
      errors.push(issue("UNRESOLVED_ASSET_REF", `${bundleName}/${rel}`, "Bundle still references plugin-level assets."));
    }
    if (/\.\.\/\.\.\/distribution-channel-v1\.json/u.test(text)) {
      errors.push(issue("UNRESOLVED_DISTRIBUTION_REF", `${bundleName}/${rel}`, "Bundle still references plugin-root distribution-channel-v1.json."));
    }
    if (text.search(refPattern) !== -1) {
      errors.push(issue("UNRESOLVED_SKILL_REF", `${bundleName}/${rel}`, "Bundle still contains a $skill-name invocation token."));
    }
    if (/SKILL\.md\/(?:references|scripts|templates|assets|evals|tests)\//u.test(text)) {
      errors.push(issue("BROKEN_SKILL_RESOURCE_REF", `${bundleName}/${rel}`, "Bundle resource path incorrectly descends through SKILL.md."));
    }
    if (/references\/skills\//u.test(text)) {
      errors.push(issue("LEGACY_SKILL_NEST", `${bundleName}/${rel}`, "Internal capabilities must use references/modules, never references/skills."));
    }
    const targetPattern = /\]\((?!https?:\/\/|mailto:)([^)#\s]+)/g;
    for (const match of text.matchAll(targetPattern)) {
      const target = path.resolve(path.dirname(md), match[1]);
      if (!fs.existsSync(target)) {
        errors.push(issue("BROKEN_LINK", `${bundleName}/${rel}`, `Linked file does not exist: ${match[1]}`));
      }
    }
  }
  const scriptFiles = [
    ...rglob(bundleRoot, ".mjs"),
    ...rglob(bundleRoot, ".cjs"),
    ...rglob(bundleRoot, ".js"),
  ];
  for (const script of scriptFiles) {
    const rel = path.relative(bundleRoot, script);
    const text = fs.readFileSync(script, "utf-8");
    const importPattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*)["'](\.\.?\/[^"']+)["']/gu;
    for (const match of text.matchAll(importPattern)) {
      const requested = match[1];
      const target = path.resolve(path.dirname(script), requested);
      const candidates = [
        target,
        `${target}.mjs`,
        `${target}.cjs`,
        `${target}.js`,
        `${target}.json`,
        path.join(target, "index.mjs"),
        path.join(target, "index.cjs"),
        path.join(target, "index.js"),
      ];
      if (!candidates.some((candidate) => fs.existsSync(candidate))) {
        errors.push(issue(
          "BROKEN_SCRIPT_IMPORT",
          `${bundleName}/${rel}`,
          `Relative script import does not exist: ${requested}`,
        ));
      }
    }
  }
  return errors;
}

function metadataBytes(skillDocs) {
  return skillDocs.reduce((total, skillDoc) => {
    const front = parseFrontmatter(skillDoc);
    return total + Buffer.byteLength(`${front.name ?? ""}\n${front.description ?? ""}\n`, "utf-8");
  }, 0);
}

function buildDiscoveryBudget(pluginRoot, outputDir, entrypoints, errors) {
  const sourceSkillDocs = rglob(path.join(pluginRoot, "skills"), "SKILL.md")
    .filter((candidate) => path.basename(candidate) === "SKILL.md");
  const publicSkillDocs = rglob(outputDir, "SKILL.md")
    .filter((candidate) => path.basename(candidate) === "SKILL.md");
  const expected = entrypoints
    .map((entry) => path.resolve(outputDir, entry, "SKILL.md"))
    .sort();
  const actual = publicSkillDocs.map((candidate) => path.resolve(candidate)).sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    errors.push(issue(
      "PUBLIC_SKILL_SURFACE",
      path.relative(pluginRoot, outputDir) || ".",
      `Release discovery must expose only ${entrypoints.join(", ")}.`,
    ));
  }
  if (entrypoints.length !== PUBLIC_SKILL_LIMIT || publicSkillDocs.length !== PUBLIC_SKILL_LIMIT) {
    errors.push(issue(
      "PUBLIC_SKILL_COUNT",
      path.relative(pluginRoot, outputDir) || ".",
      `Release surface must contain exactly ${PUBLIC_SKILL_LIMIT} public Skills.`,
    ));
  }
  const publicBytes = metadataBytes(publicSkillDocs);
  if (publicBytes >= PUBLIC_DISCOVERY_BYTE_LIMIT) {
    errors.push(issue(
      "DISCOVERY_INPUT_BUDGET",
      path.relative(pluginRoot, outputDir) || ".",
      `Public discovery metadata (${publicBytes} bytes) must remain below ${PUBLIC_DISCOVERY_BYTE_LIMIT} bytes.`,
    ));
  }
  return {
    source_skill_count: sourceSkillDocs.length,
    public_skill_count: publicSkillDocs.length,
    public_metadata_bytes: publicBytes,
    maximum_metadata_bytes_exclusive: PUBLIC_DISCOVERY_BYTE_LIMIT,
    within_budget: publicBytes < PUBLIC_DISCOVERY_BYTE_LIMIT,
  };
}

export function build(pluginRootArg, outputDirArg) {
  const pluginRoot = path.resolve(pluginRootArg);
  const outputDir = path.resolve(outputDirArg);
  const index = JSON.parse(
    fs.readFileSync(path.join(pluginRoot, "assets", "plugin-index-v1.json"), "utf-8"),
  );
  const entrypoints = [...(index.public_entrypoints ?? [])];
  const skillNames = new Set(
    fs.readdirSync(path.join(pluginRoot, "skills")).filter((name) => isDir(path.join(pluginRoot, "skills", name))),
  );
  const sharedHelper = path.join(pluginRoot, "scripts", "validate_json_schema.mjs");
  const distributionSource = path.join(pluginRoot, DISTRIBUTION_MANIFEST_FILE);
  const errors = [];
  const bundles = [];

  fs.mkdirSync(outputDir, { recursive: true });
  for (const existing of fs.readdirSync(outputDir, { withFileTypes: true })) {
    if (existing.isDirectory() && !entrypoints.includes(existing.name)) {
      fs.rmSync(path.join(outputDir, existing.name), { recursive: true, force: true });
    }
  }

  for (const entry of entrypoints) {
    if (!skillNames.has(entry)) {
      errors.push(issue("UNKNOWN_ENTRYPOINT", entry, "Public entrypoint has no skill directory."));
      continue;
    }
    const bundleRoot = path.join(outputDir, entry);
    if (fs.existsSync(bundleRoot)) {
      fs.rmSync(bundleRoot, { recursive: true });
    }
    const closure = findClosure(pluginRoot, entry, skillNames);
    copySkillDir(path.join(pluginRoot, "skills", entry), bundleRoot);
    for (const member of closure.slice(1)) {
      const source = path.join(pluginRoot, "skills", member);
      const modulesRoot = path.join(bundleRoot, "references", "modules");
      copyModuleResources(source, path.join(modulesRoot, member));
      writeModuleDoc(
        path.join(source, "SKILL.md"),
        path.join(modulesRoot, member, "MODULE.md"),
        member,
      );
    }

    const usedAssets = new Set(ALWAYS_BUNDLED_PLUGIN_ASSETS);
    for (const md of rglob(bundleRoot, ".md")) {
      rewriteMarkdown(md, bundleRoot, skillNames, usedAssets);
    }
    for (const asset of [...usedAssets].sort()) {
      const source = path.join(pluginRoot, "assets", asset);
      const target = path.join(bundleRoot, "assets", "plugin", asset);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(source, target);
    }
    const distributionTarget = path.join(bundleRoot, "assets", "plugin", DISTRIBUTION_MANIFEST_FILE);
    fs.mkdirSync(path.dirname(distributionTarget), { recursive: true });
    fs.copyFileSync(distributionSource, distributionTarget);
    const allBundledAssets = [...new Set([...usedAssets, DISTRIBUTION_MANIFEST_FILE])].sort();

    const vendored = [];
    for (const script of rglob(bundleRoot, ".mjs")) {
      rewriteEntrypointSkillImports(script, bundleRoot, skillNames);
      if (vendorSharedValidator(script, sharedHelper)) {
        vendored.push(path.relative(bundleRoot, script));
      }
    }
    vendored.sort();
    const bundleErrors = checkBundle(bundleRoot, skillNames);
    errors.push(...bundleErrors);
    bundles.push({
      skill: entry,
      closure,
      bundled_internal_modules: closure.length - 1,
      plugin_assets: allBundledAssets,
      content_sha256: contentSha256(bundleRoot),
      vendored_shared_validators: vendored,
      valid: !bundleErrors.length,
    });
  }

  const discoveryBudget = buildDiscoveryBudget(pluginRoot, outputDir, entrypoints, errors);
  const hermesIndexSchemaRef = index.hermes_skills_index_schema_ref
    ?? `./${HERMES_INDEX_SCHEMA_FILE}`;
  const hermesIndexSchema = JSON.parse(
    fs.readFileSync(path.resolve(path.join(pluginRoot, "assets"), hermesIndexSchemaRef), "utf-8"),
  );
  const hermesIndex = buildHermesIndex(
    outputDir,
    bundles,
    index,
    hermesIndexSchema,
    errors,
  );

  const manifest = {
    schema_version: "cuebook-release-skills-manifest-v2",
    catalog_version: index.catalog_version ?? null,
    plugin_version: index.plugin_version ?? null,
    discovery_budget: discoveryBudget,
    hermes_well_known_index: {
      schema_version: hermesIndex.schema_version,
      skill_count: hermesIndex.skills.length,
      file_count: hermesIndex.skills.reduce((sum, skill) => sum + skill.files.length, 0),
    },
    bundles,
    valid: !errors.length,
    errors,
  };
  fs.writeFileSync(
    path.join(outputDir, "release-manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  return manifest;
}

function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args.some((arg) => arg.startsWith("-"))) {
    process.stderr.write("usage: build_release_skills.mjs plugin_root output_dir\n");
    process.exit(2);
  }
  const manifest = build(args[0], args[1]);
  process.stdout.write(JSON.stringify(manifest, null, 2) + "\n");
  process.exit(manifest.valid ? 0 : 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  main();
}
