#!/usr/bin/env node

// Keep the checked-in Cuebook OpenCLI distribution aligned with its Git branch.
// Skill workflows, CLI wire contracts, and the GitHub Releases CLI installer
// are shared; only channel-bound origins, server flags, and well-known Skill
// base URLs change between production (main -> cuebook.app) and development
// (dev -> cuebook.xyz).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const GITHUB_RELEASE_INSTALL_SCRIPT_URL =
  "https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh";

export const RETIRED_WEB_INSTALL_SCRIPT_URLS = Object.freeze([
  "https://cuebook.app/cli/install.sh",
  "https://cuebook.xyz/cli/install.sh",
]);

export const DISTRIBUTION_CHANNELS = Object.freeze({
  development: Object.freeze({
    schema_version: "cuebook-distribution-channel-v1",
    channel: "development",
    web_origin: "https://cuebook.xyz",
    install_script_url: GITHUB_RELEASE_INSTALL_SCRIPT_URL,
    skills_base_url: "https://cuebook.xyz/.well-known/skills",
  }),
  production: Object.freeze({
    schema_version: "cuebook-distribution-channel-v1",
    channel: "production",
    web_origin: "https://cuebook.app",
    install_script_url: GITHUB_RELEASE_INSTALL_SCRIPT_URL,
    skills_base_url: "https://cuebook.app/.well-known/skills",
  }),
});

const HERMES_CHECKOUTS = Object.freeze({
  development: Object.freeze({ ref: "dev", directory: "cuebook-skills-dev" }),
  production: Object.freeze({ ref: "main", directory: "cuebook-skills-main" }),
});

const FILES = Object.freeze({
  manifest: "plugins/cuebook/distribution-channel-v1.json",
  runtimeManifest: "plugins/runtime/cuebook/distribution-channel-v1.json",
});

export const CHANNEL_BOUND_PLATFORM_GUIDES = Object.freeze([
  "cursor.md",
  "generic-agent-skills.md",
  "hermes.md",
  "openclaw.md",
]);

const MANIFEST_FIELDS = Object.freeze([
  "schema_version",
  "channel",
  "web_origin",
  "install_script_url",
  "skills_base_url",
]);

const CUEBOOK_SCHEMA_ID = /^https:\/\/cuebook\.(?:app|xyz)\//u;
const jsonText = (value) => `${JSON.stringify(value, null, 2)}\n`;

function readJson(root, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
}

function distributionSchemaFiles(root) {
  const pluginRoot = path.join(root, "plugins", "cuebook");
  if (!fs.existsSync(pluginRoot)) return [];
  const files = [];
  const visit = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(target);
      else if (entry.isFile() && entry.name.endsWith(".schema.json")) {
        files.push(path.relative(root, target).split(path.sep).join("/"));
      }
    }
  };
  visit(pluginRoot);
  return files.sort();
}

function bundledDistributionManifests(root) {
  const found = [];
  if (fs.existsSync(path.join(root, FILES.runtimeManifest))) {
    found.push(FILES.runtimeManifest);
  }
  for (const base of ["skills", "plugins/runtime/cuebook/skills"]) {
    const dir = path.join(root, base);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const rel = `${base}/${entry.name}/assets/plugin/distribution-channel-v1.json`;
      if (fs.existsSync(path.join(root, rel))) found.push(rel);
    }
  }
  return found.sort();
}

export function distributionChannel(name) {
  const channel = DISTRIBUTION_CHANNELS[name];
  if (!channel) {
    throw new Error(`Unknown Cuebook distribution channel: ${name}`);
  }
  return channel;
}

export function distributionWrites(rootArg, channelName) {
  const root = path.resolve(rootArg);
  const channel = distributionChannel(channelName);
  const writes = new Map([[FILES.manifest, jsonText(channel)]]);

  for (const relativePath of distributionSchemaFiles(root)) {
    const absolutePath = path.join(root, relativePath);
    const text = fs.readFileSync(absolutePath, "utf8");
    const schema = JSON.parse(text);
    if (typeof schema.$id !== "string" || !CUEBOOK_SCHEMA_ID.test(schema.$id)) continue;
    const schemaUrl = new URL(schema.$id);
    const nextId = `${channel.web_origin}${schemaUrl.pathname}${schemaUrl.search}${schemaUrl.hash}`;
    const currentLiteral = JSON.stringify(schema.$id);
    if (!text.includes(currentLiteral)) {
      throw new Error(`${relativePath} does not contain its parsed $id literal.`);
    }
    writes.set(relativePath, text.replace(currentLiteral, JSON.stringify(nextId)));
  }

  for (const guideName of CHANNEL_BOUND_PLATFORM_GUIDES) {
    const relativePath = `plugins/cuebook/platforms/${guideName}`;
    const absolutePath = path.join(root, relativePath);
    if (!fs.existsSync(absolutePath)) continue;
    let text = fs.readFileSync(absolutePath, "utf8");
    for (const retiredUrl of RETIRED_WEB_INSTALL_SCRIPT_URLS) {
      text = text.replaceAll(retiredUrl, channel.install_script_url);
    }
    for (const candidate of Object.values(DISTRIBUTION_CHANNELS)) {
      text = text.replaceAll(candidate.install_script_url, channel.install_script_url);
      text = text.replaceAll(candidate.skills_base_url, channel.skills_base_url);
      text = text.replaceAll(`${candidate.web_origin}/cli/auth`, `${channel.web_origin}/cli/auth`);
      text = text.replaceAll(
        `CUEBOOK_SERVER_URL="${candidate.web_origin}"`,
        `CUEBOOK_SERVER_URL="${channel.web_origin}"`,
      );
      text = text.replaceAll(
        `--server ${candidate.web_origin}`,
        `--server ${channel.web_origin}`,
      );
    }
    if (guideName === "hermes.md") {
      const checkout = HERMES_CHECKOUTS[channelName];
      text = text
        .replace(
          /cuebook_skills_branch="(?:dev|main)"/gu,
          `cuebook_skills_branch="${checkout.ref}"`,
        )
        .replace(/cuebook-skills-(?:dev|main)/gu, checkout.directory);
    }
    writes.set(relativePath, text);
  }

  return writes;
}

function validateManifestFields(manifest, selected, file, add) {
  for (const field of MANIFEST_FIELDS) {
    if (manifest[field] !== selected[field]) {
      add(file, `${field} must equal ${JSON.stringify(selected[field])} for ${selected.channel}.`);
    }
  }
  for (const key of Object.keys(manifest)) {
    if (!MANIFEST_FIELDS.includes(key)) {
      add(file, `Unexpected field ${JSON.stringify(key)} in distribution manifest.`);
    }
  }
}

export function collectDistributionIssues(rootArg, expectedChannel) {
  const root = path.resolve(rootArg);
  const issues = [];
  const add = (file, message) => issues.push({
    code: "DISTRIBUTION_CHANNEL",
    file,
    message,
  });

  let manifest;
  try {
    manifest = readJson(root, FILES.manifest);
  } catch (error) {
    add(FILES.manifest, `Cannot read the distribution manifest: ${error.message}`);
    return issues;
  }

  const selected = DISTRIBUTION_CHANNELS[manifest.channel];
  if (!selected) {
    add(FILES.manifest, `Unsupported channel ${JSON.stringify(manifest.channel)}.`);
    return issues;
  }
  validateManifestFields(manifest, selected, FILES.manifest, add);

  if (expectedChannel && manifest.channel !== expectedChannel) {
    add(
      FILES.manifest,
      `Expected the ${expectedChannel} channel, found ${JSON.stringify(manifest.channel)}.`,
    );
  }

  for (const bundledPath of bundledDistributionManifests(root)) {
    try {
      const bundled = readJson(root, bundledPath);
      validateManifestFields(bundled, selected, bundledPath, add);
    } catch (error) {
      add(bundledPath, `Cannot read bundled distribution manifest: ${error.message}`);
    }
  }

  for (const guideName of CHANNEL_BOUND_PLATFORM_GUIDES) {
    const relativePath = `plugins/cuebook/platforms/${guideName}`;
    const absolutePath = path.join(root, relativePath);
    if (!fs.existsSync(absolutePath)) {
      add(relativePath, "Cannot read the channel-bound platform guide.");
      continue;
    }
    const text = fs.readFileSync(absolutePath, "utf8");
    if (!text.includes(selected.install_script_url)) {
      add(relativePath, `Platform guide must use ${selected.install_script_url}.`);
    }
    for (const retiredUrl of RETIRED_WEB_INSTALL_SCRIPT_URLS) {
      if (text.includes(retiredUrl)) {
        add(relativePath, `Platform guide must not retain retired CLI install script ${retiredUrl}.`);
      }
    }
    if (
      !text.includes(`--server ${selected.web_origin}`)
      && !text.includes(`CUEBOOK_SERVER_URL="${selected.web_origin}"`)
    ) {
      add(relativePath, `Platform guide must bind cbk commands to ${selected.web_origin}.`);
    }
    for (const candidate of Object.values(DISTRIBUTION_CHANNELS)) {
      if (candidate.channel !== selected.channel && text.includes(candidate.web_origin)) {
        add(
          relativePath,
          `Platform guide must not retain the ${candidate.channel} origin ${candidate.web_origin}.`,
        );
      }
    }
    if (guideName === "hermes.md") {
      if (!text.includes(selected.skills_base_url)) {
        add(relativePath, `Hermes guide must use ${selected.skills_base_url}.`);
      }
      const checkout = HERMES_CHECKOUTS[selected.channel];
      if (
        !text.includes(`cuebook_skills_branch="${checkout.ref}"`)
        || !text.includes(`/plugin-sources/${checkout.directory}`)
        || !text.includes('pull --ff-only origin "${cuebook_skills_branch}"')
        || !text.includes('rev-parse "origin/${cuebook_skills_branch}"')
      ) {
        add(relativePath, `Hermes checkout must use the ${checkout.ref} distribution branch.`);
      }
      for (const [channelName, candidate] of Object.entries(HERMES_CHECKOUTS)) {
        if (
          channelName !== selected.channel
          && (
            text.includes(`cuebook_skills_branch="${candidate.ref}"`)
            || text.includes(`/plugin-sources/${candidate.directory}`)
          )
        ) {
          add(
            relativePath,
            `Hermes checkout must not retain the ${candidate.ref} distribution branch.`,
          );
        }
      }
    }
  }

  const platformsDir = path.join(root, "plugins", "cuebook", "platforms");
  if (fs.existsSync(platformsDir)) {
    const channelBoundSet = new Set(CHANNEL_BOUND_PLATFORM_GUIDES);
    for (const entry of fs.readdirSync(platformsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".md") || channelBoundSet.has(entry.name)) {
        continue;
      }
      const relativePath = `plugins/cuebook/platforms/${entry.name}`;
      const text = fs.readFileSync(path.join(platformsDir, entry.name), "utf8");
      for (const retiredUrl of RETIRED_WEB_INSTALL_SCRIPT_URLS) {
        if (text.includes(retiredUrl)) {
          add(relativePath, `Platform guide must not retain retired CLI install script ${retiredUrl}.`);
        }
      }
    }
  }

  for (const relativePath of distributionSchemaFiles(root)) {
    let schema;
    try {
      schema = readJson(root, relativePath);
    } catch (error) {
      add(relativePath, `Cannot read the JSON Schema: ${error.message}`);
      continue;
    }
    if (typeof schema.$id !== "string" || !CUEBOOK_SCHEMA_ID.test(schema.$id)) continue;
    if (new URL(schema.$id).origin !== selected.web_origin) {
      add(relativePath, `Schema $id must use ${selected.web_origin}.`);
    }
  }

  return issues;
}

export function configureDistributionChannel(rootArg, channelName) {
  const root = path.resolve(rootArg);
  const writes = distributionWrites(root, channelName);
  for (const [relativePath, text] of writes) {
    fs.writeFileSync(path.join(root, relativePath), text, "utf8");
  }
  return {
    channel: channelName,
    files: [...writes.keys()],
  };
}

function parseArgs(argv) {
  const options = { check: false, expectedChannel: undefined };
  const positional = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--check") options.check = true;
    else if (arg === "--expected-channel") options.expectedChannel = argv[++index];
    else if (arg.startsWith("-")) throw new Error(`Unknown option: ${arg}`);
    else positional.push(arg);
  }
  if (options.check) {
    if (positional.length !== 0) throw new Error("--check does not accept a channel argument.");
    if (options.expectedChannel) distributionChannel(options.expectedChannel);
  } else if (positional.length !== 1) {
    throw new Error(
      "usage: configure_distribution_channel.mjs production|development OR --check [--expected-channel production|development]",
    );
  }
  return { ...options, channel: positional[0] };
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const options = parseArgs(process.argv.slice(2));
  if (options.check) {
    const issues = collectDistributionIssues(root, options.expectedChannel);
    if (issues.length > 0) {
      for (const issue of issues) process.stderr.write(`- ${issue.file}: ${issue.message}\n`);
      process.exitCode = 1;
      return;
    }
    const manifest = readJson(root, FILES.manifest);
    process.stdout.write(`${JSON.stringify({
      valid: true,
      channel: manifest.channel,
      web_origin: manifest.web_origin,
      install_script_url: manifest.install_script_url,
    }, null, 2)}\n`);
    return;
  }
  const result = configureDistributionChannel(root, options.channel);
  process.stdout.write(`${JSON.stringify({ ...result, next: "Run npm run build:release before committing." }, null, 2)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
