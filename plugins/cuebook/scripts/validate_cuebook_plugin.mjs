#!/usr/bin/env node
// Validate Cuebook OpenCLI packaging, channel isolation, wire-contract parity,
// and the five public Agent Skills bundles.

import { readFileSync, readdirSync, existsSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CHANNEL_BOUND_PLATFORM_GUIDES,
  DISTRIBUTION_CHANNELS,
  RETIRED_WEB_INSTALL_SCRIPT_URLS,
} from "./configure_distribution_channel.mjs";
import { validateInstance } from "./validate_json_schema.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

const PRODUCTION_INSTALL_URL = DISTRIBUTION_CHANNELS.production.install_script_url;
const DEVELOPMENT_INSTALL_URL = DISTRIBUTION_CHANNELS.development.install_script_url;

export const EXPECTED_PUBLIC_ENTRYPOINT_ORDER = Object.freeze([
  "query-cuebook",
  "variant-hunter",
  "chain-dispersion",
  "morning-desk-brief",
  "portfolio-watch",
]);

export const EXPECTED_CLI_SCOPES = Object.freeze([
  "market:read",
  "assets:read",
  "filings:read",
  "smart:read",
  "kol:read",
  "scout:read",
  "calendar:read",
  "pack:read",
  "me:read",
  "watch:read",
  "watch:write",
]);

export const EXPECTED_DOMAIN_SCOPES = Object.freeze({
  market: ["market:read"],
  assets: ["assets:read"],
  filings: ["filings:read"],
  smart: ["smart:read"],
  kol: ["kol:read"],
  scout: ["scout:read"],
  calendar: ["calendar:read"],
  pack: ["pack:read"],
  me: ["me:read"],
  watch: ["watch:read", "watch:write"],
});

export const EXPECTED_WRITE_METHOD_IDS = Object.freeze([
  "watch.items.create",
  "watch.items.stop",
]);

const RETIRED_CLI_COMMAND_PATTERN = /\b(?:cbk\s+filings\s+scan|cbk\s+filings\s+risk-diff|filings\.edgar\.scan|filings\.risks\.diff|watch\.records\.list|watch\.item\.create|watch\.item\.stop)\b/u;

export const PLATFORM_GUIDES = new Set([
  "claude-code.md",
  "codex.md",
  "cursor.md",
  "generic-agent-skills.md",
  "hermes.md",
  "openclaw.md",
]);

const RETIRED_MCP_ONLY_GUIDES = Object.freeze([
  "chatgpt.md",
  "claude-desktop.md",
  "generic-mcp.md",
  "grok.md",
]);

const CHANNEL_BOUND_PLATFORM_GUIDE_SET = new Set(CHANNEL_BOUND_PLATFORM_GUIDES);

export function load(filePath) {
  return JSON.parse(readFileSync(filePath, "utf-8"));
}

function isDict(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function norm(value) {
  return value === undefined ? null : value;
}

function deepEqualPy(a, b) {
  a = norm(a);
  b = norm(b);
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, index) => deepEqualPy(item, b[index]));
  }
  if (isDict(a) && isDict(b)) {
    const ka = Object.keys(a);
    if (ka.length !== Object.keys(b).length) return false;
    return ka.every((key) => Object.hasOwn(b, key) && deepEqualPy(a[key], b[key]));
  }
  return false;
}

function findNamedFiles(root, fileName) {
  const found = [];
  const walk = (directory) => {
    if (!existsSync(directory)) return;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(target);
      else if (entry.name === fileName) found.push(target);
    }
  };
  walk(root);
  return found.sort();
}

function filesUnder(root) {
  const found = [];
  const walk = (directory) => {
    if (!existsSync(directory)) return;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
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

const setEq = (a, b) => a.size === b.size && [...a].every((item) => b.has(item));

export function validate(pluginRoot, options = {}) {
  const errors = [];
  const repositoryRoot = path.resolve(options.repositoryRoot ?? path.join(pluginRoot, "..", ".."));
  const runtimeRoot = path.resolve(
    options.runtimeRoot ?? path.join(repositoryRoot, "plugins", "runtime", "cuebook"),
  );

  const check = (condition, code, errorPath, message) => {
    if (!condition) errors.push({ code, path: errorPath, message });
  };

  // 1. Retired MCP & submission artifacts must remain absent.
  check(
    !existsSync(path.join(pluginRoot, "runtime-template", ".mcp.json"))
      && !existsSync(path.join(runtimeRoot, ".mcp.json")),
    "RETIRED_MCP_CONFIG",
    ".mcp.json",
    "Retired remote .mcp.json connector configuration must not exist.",
  );
  check(
    !existsSync(path.join(repositoryRoot, "submission", "openai")),
    "RETIRED_OPENAI_SUBMISSION",
    "submission/openai",
    "Retired OpenAI MCP submission packet must remain removed.",
  );
  check(
    !existsSync(path.join(repositoryRoot, "plugins", "hermes", "cuebook-auth")),
    "RETIRED_HERMES_OAUTH_BRIDGE",
    "plugins/hermes/cuebook-auth",
    "Retired Hermes MCP OAuth bridge must remain removed.",
  );

  const assetsRoot = path.join(pluginRoot, "assets");
  const manifest = load(path.join(runtimeRoot, ".codex-plugin", "plugin.json"));
  const claudeManifestPath = path.join(runtimeRoot, ".claude-plugin", "plugin.json");
  const distribution = load(path.join(pluginRoot, "distribution-channel-v1.json"));
  const index = load(path.join(assetsRoot, "plugin-index-v1.json"));
  const opencliContract = load(path.resolve(assetsRoot, index.opencli_contract_ref));
  const runtimeCompatibility = load(
    path.resolve(assetsRoot, index.runtime_compatibility_ref),
  );

  // 2. Platform guides & canonical INSTALL.md checks.
  const platformsRoot = path.join(pluginRoot, "platforms");
  const installGuidePath = path.join(pluginRoot, "INSTALL.md");
  const installGuide = existsSync(installGuidePath)
    ? readFileSync(installGuidePath, "utf-8")
    : "";
  const platformIndexPath = path.join(platformsRoot, "README.md");
  const platformIndex = existsSync(platformIndexPath)
    ? readFileSync(platformIndexPath, "utf-8")
    : "";
  const platformGuideFiles = new Set(
    existsSync(platformsRoot)
      ? readdirSync(platformsRoot, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && entry.name !== "README.md")
        .map((entry) => entry.name)
      : [],
  );
  for (const retiredGuide of RETIRED_MCP_ONLY_GUIDES) {
    check(
      !platformGuideFiles.has(retiredGuide),
      "RETIRED_MCP_PLATFORM_DOC",
      `platforms/${retiredGuide}`,
      "Retired remote-MCP-only platform guides must not reappear.",
    );
  }
  check(
    setEq(platformGuideFiles, PLATFORM_GUIDES),
    "PLATFORM_DOC_SET",
    "platforms",
    "Platform documentation must contain exactly the six supported Agent Skills + CLI host guides plus its README index.",
  );
  check(
    existsSync(installGuidePath),
    "INSTALL_ENTRYPOINT",
    "INSTALL.md",
    "The Plugin must expose one canonical AI-agent installation entrypoint.",
  );
  check(
    installGuide.includes("(distribution-channel-v1.json)")
      && installGuide.includes("(platforms/README.md)"),
    "INSTALL_ENTRYPOINT",
    "INSTALL.md",
    "The installation entrypoint must bind to the current distribution manifest and platform matrix.",
  );
  check(
    /explicit\s+user\s+confirmation/u.test(installGuide)
      && /approval\s+belongs\s+to\s+the\s+user/u.test(installGuide)
      && /one\s+smallest\s+useful\s+read/u.test(installGuide)
      && installGuide.includes("package_inventory_defect")
      && installGuide.includes("Live verification gate (maintainers only)"),
    "INSTALL_VERIFICATION_GATE",
    "INSTALL.md",
    "The installation entrypoint must separate CLI install confirmation, Split-Flow login approval, and read proof from maintainer release verification.",
  );
  check(
    !/[\u3400-\u9fff]/u.test(installGuide),
    "PLATFORM_DOC_LANGUAGE",
    "INSTALL.md",
    "The canonical installation entrypoint must remain English-only.",
  );
  check(
    platformIndex.includes("(../INSTALL.md)"),
    "INSTALL_ENTRYPOINT",
    "platforms/README.md",
    "The platform matrix must link back to the canonical installation entrypoint.",
  );
  check(
    platformIndex.includes(PRODUCTION_INSTALL_URL)
      && platformIndex.includes("distribution-channel-v1.json"),
    "PLATFORM_CLI_INSTALL_ENDPOINT",
    "platforms/README.md",
    "The platform matrix must document the production Cuebook CLI install script and channel manifest.",
  );
  for (const retiredUrl of RETIRED_WEB_INSTALL_SCRIPT_URLS) {
    check(
      !platformIndex.includes(retiredUrl),
      "PLATFORM_CLI_INSTALL_ENDPOINT",
      "platforms/README.md",
      `The platform matrix must not retain retired Web CLI install endpoint ${retiredUrl}.`,
    );
  }
  check(
    !/[\u3400-\u9fff]/u.test(platformIndex),
    "PLATFORM_DOC_LANGUAGE",
    "platforms/README.md",
    "Public platform documentation must remain English-only.",
  );

  for (const guideName of PLATFORM_GUIDES) {
    const guidePath = path.join(platformsRoot, guideName);
    if (!existsSync(guidePath)) continue;
    const guide = readFileSync(guidePath, "utf-8");
    const expectedInstallUrl = CHANNEL_BOUND_PLATFORM_GUIDE_SET.has(guideName)
      ? distribution.install_script_url
      : PRODUCTION_INSTALL_URL;
    check(
      guide.includes(expectedInstallUrl),
      "PLATFORM_CLI_INSTALL_ENDPOINT",
      `platforms/${guideName}`,
      CHANNEL_BOUND_PLATFORM_GUIDE_SET.has(guideName)
        ? `The host guide must use the selected ${distribution.channel} CLI install script ${distribution.install_script_url}.`
        : "The host guide must reference the production Cuebook CLI install script.",
    );
    if (CHANNEL_BOUND_PLATFORM_GUIDE_SET.has(guideName)) {
      const otherInstallUrl = distribution.channel === "production"
        ? DEVELOPMENT_INSTALL_URL
        : PRODUCTION_INSTALL_URL;
      if (otherInstallUrl !== expectedInstallUrl) {
        check(
          !guide.includes(otherInstallUrl),
          "PLATFORM_CLI_INSTALL_ENDPOINT",
          `platforms/${guideName}`,
          `The channel-bound host guide must not retain ${otherInstallUrl}.`,
        );
      }
    }
    for (const retiredUrl of RETIRED_WEB_INSTALL_SCRIPT_URLS) {
      check(
        !guide.includes(retiredUrl),
        "PLATFORM_CLI_INSTALL_ENDPOINT",
        `platforms/${guideName}`,
        `The host guide must not retain retired Web CLI install endpoint ${retiredUrl}.`,
      );
    }
    check(
      /\*\*Live status:\*\*/u.test(guide),
      "PLATFORM_LIVE_STATUS",
      `platforms/${guideName}`,
      "Every host guide must distinguish live verification status from static package validation.",
    );
    check(
      guide.includes("live verification gate")
        && guide.includes("(../INSTALL.md#live-verification-gate)"),
      "PLATFORM_VERIFICATION_GATE",
      `platforms/${guideName}`,
      "Every host guide must route to the canonical installation entrypoint's live verification gate.",
    );
    check(
      !/[\u3400-\u9fff]/u.test(guide),
      "PLATFORM_DOC_LANGUAGE",
      `platforms/${guideName}`,
      "Public platform documentation must remain English-only.",
    );
    check(
      platformIndex.includes(`(${guideName})`),
      "PLATFORM_INDEX_LINK",
      "platforms/README.md",
      `The platform matrix must link ${guideName}.`,
    );
    check(
      installGuide.includes(`(platforms/${guideName})`),
      "INSTALL_PLATFORM_ROUTE",
      "INSTALL.md",
      `The installation entrypoint must route ${guideName}.`,
    );
  }

  // 3. Host manifests & JSON Schema validation.
  check(manifest.name === "cuebook", "PLUGIN_NAME", "plugin.json.name", "Unexpected Codex plugin name.");
  check(
    manifest.skills === "./skills/",
    "PLUGIN_PUBLIC_SKILL_ROOT",
    "plugin.json.skills",
    "Codex must discover only the generated runtime skills directory.",
  );
  check(
    manifest.mcpServers === undefined,
    "PLUGIN_RETIRED_MCP_FIELD",
    "plugin.json.mcpServers",
    "Codex plugin.json must not declare mcpServers.",
  );

  check(
    existsSync(claudeManifestPath),
    "CLAUDE_PLUGIN_MANIFEST",
    ".claude-plugin/plugin.json",
    "Claude Code distribution requires a native plugin manifest.",
  );
  if (existsSync(claudeManifestPath)) {
    const claudeManifest = load(claudeManifestPath);
    check(claudeManifest.name === "cuebook", "CLAUDE_PLUGIN_NAME", ".claude-plugin/plugin.json.name", "Unexpected Claude Code plugin name.");
    check(
      claudeManifest.skills === "./skills/",
      "CLAUDE_PLUGIN_PUBLIC_SKILL_ROOT",
      ".claude-plugin/plugin.json.skills",
      "Claude Code must discover only the five generated public Skills.",
    );
    check(
      claudeManifest.mcpServers === undefined,
      "CLAUDE_PLUGIN_RETIRED_MCP_FIELD",
      ".claude-plugin/plugin.json.mcpServers",
      "Claude Code plugin.json must not declare mcpServers.",
    );
    check(
      claudeManifest.version === String(manifest.version ?? "").split("+")[0],
      "CLAUDE_PLUGIN_VERSION_DRIFT",
      ".claude-plugin/plugin.json.version",
      "Claude Code and Codex manifests must share the same release version.",
    );
  }

  for (const [artifactName, payload, schemaRef] of [
    ["opencli-contract-v1.json", opencliContract, index.opencli_contract_schema_ref],
    ["runtime-compatibility-v1.json", runtimeCompatibility, index.runtime_compatibility_schema_ref],
  ]) {
    const schema = load(path.resolve(assetsRoot, schemaRef));
    for (const schemaError of validateInstance(payload, schema)) {
      errors.push({
        code: schemaError.code,
        path: `${artifactName}:${schemaError.path}`,
        message: schemaError.message,
      });
    }
  }

  // 4. OpenCLI wire contract alignment.
  check(
    opencliContract.minimum_cli_version === "0.3.0",
    "OPENCLI_MIN_VERSION",
    "opencli-contract-v1.json.minimum_cli_version",
    "OpenCLI contract must require cbk >= 0.3.0.",
  );
  check(
    deepEqualPy(opencliContract.scopes, EXPECTED_CLI_SCOPES),
    "OPENCLI_SCOPES",
    "opencli-contract-v1.json.scopes",
    "OpenCLI contract must expose the exact ordered 11 CLI_SCOPES.",
  );
  check(
    deepEqualPy(opencliContract.domains, EXPECTED_DOMAIN_SCOPES),
    "OPENCLI_DOMAINS",
    "opencli-contract-v1.json.domains",
    "OpenCLI contract must map the 10 domains to the exact 11 CLI_SCOPES.",
  );
  const methods = Array.isArray(opencliContract.methods) ? opencliContract.methods : [];
  const methodIds = methods.map((item) => item?.id);
  check(
    methods.length === 36 && new Set(methodIds).size === 36,
    "OPENCLI_METHOD_COUNT",
    "opencli-contract-v1.json.methods",
    "OpenCLI contract must enumerate all 36 unique catalog methods.",
  );
  const writeMethods = methods.filter((item) => item?.risk !== "read");
  const writeMethodIds = writeMethods.map((item) => item?.id).sort();
  check(
    deepEqualPy(writeMethodIds, EXPECTED_WRITE_METHOD_IDS)
      && writeMethods.every(
        (item) => item?.risk === "write" && deepEqualPy(item?.requiredScopes, ["watch:write"]),
      ),
    "OPENCLI_WRITE_SURFACE",
    "opencli-contract-v1.json.methods",
    "OpenCLI catalog must expose 34 read-only methods and exactly 2 confirmation-gated watch:write methods (watch.items.create, watch.items.stop).",
  );

  // 5. Public Skills inventory, bundled assets, and behavioral contracts.
  const skillsRoot = path.join(pluginRoot, "skills");
  const skillDirs = new Set(
    readdirSync(skillsRoot).filter((name) => existsSync(path.join(skillsRoot, name, "SKILL.md"))),
  );
  const publicSkillsRoot = path.join(runtimeRoot, "skills");
  const publicSkillDocs = findNamedFiles(publicSkillsRoot, "SKILL.md");
  const publicSkillIds = new Set(
    existsSync(publicSkillsRoot)
      ? readdirSync(publicSkillsRoot, { withFileTypes: true })
        .filter((entry) => (
          entry.isDirectory()
          && existsSync(path.join(publicSkillsRoot, entry.name, "SKILL.md"))
        ))
        .map((entry) => entry.name)
      : [],
  );

  check(
    deepEqualPy(index.public_entrypoints, EXPECTED_PUBLIC_ENTRYPOINT_ORDER),
    "PUBLIC_ENTRYPOINT_SET",
    "plugin-index-v1.json.public_entrypoints",
    "Public entrypoints must equal query-cuebook, variant-hunter, chain-dispersion, morning-desk-brief, and portfolio-watch.",
  );
  check(
    index.default_entrypoint === "query-cuebook",
    "INDEX_DEFAULT_ENTRYPOINT",
    "plugin-index-v1.json.default_entrypoint",
    "query-cuebook must remain the default entrypoint.",
  );
  check(
    index.skill_count === 5 && skillDirs.size === 5,
    "SKILL_COUNT",
    "plugin-index-v1.json.skill_count",
    "Packaged source Skills count must equal 5.",
  );
  check(
    setEq(skillDirs, new Set(EXPECTED_PUBLIC_ENTRYPOINT_ORDER)),
    "SOURCE_SKILL_SET",
    "plugins/cuebook/skills",
    "Source skills directory must contain exactly the five OpenCLI public Skills.",
  );
  check(
    publicSkillDocs.length === 5 && setEq(publicSkillIds, new Set(EXPECTED_PUBLIC_ENTRYPOINT_ORDER)),
    "PLUGIN_PUBLIC_SKILL_SET",
    "public-skills",
    "Runtime bundle must expose exactly the five public SKILL.md files.",
  );
  check(
    publicSkillDocs.every((skillDoc) => (
      path.dirname(path.relative(publicSkillsRoot, skillDoc)).split(path.sep).length === 1
    )),
    "PLUGIN_NESTED_SKILL",
    "public-skills",
    "Internal capabilities must never appear as nested SKILL.md files.",
  );

  for (const skillId of EXPECTED_PUBLIC_ENTRYPOINT_ORDER) {
    const skillDocPath = path.join(skillsRoot, skillId, "SKILL.md");
    const body = existsSync(skillDocPath) ? readFileSync(skillDocPath, "utf-8") : "";
    check(
      body.includes("distribution-channel-v1.json")
        && body.includes('PATH="$HOME/.local/bin:$PATH" cbk')
        && body.includes("--server <web_origin>")
        && body.includes("curl -fsSL")
        && body.includes("cbk whoami --json")
        && body.includes("cbk auth login --no-wait")
        && body.includes("cbk auth login --complete")
        && body.includes("verificationUrl")
        && body.includes("userCode")
        && body.includes('accessTier === "none"')
        && body.includes("SUBSCRIPTION_REQUIRED"),
      "SKILL_READINESS_CONTRACT",
      `skills/${skillId}/SKILL.md`,
      `Skill ${skillId} must enforce channel-aware PATH/server flags, user-confirmed curl install, Split-Flow device login, and distinct subscription-only recovery.`,
    );

    const skillDir = path.join(skillsRoot, skillId);
    for (const rel of filesUnder(skillDir).filter((f) => f.endsWith(".md"))) {
      const mdText = readFileSync(path.join(skillDir, rel), "utf-8");
      check(
        !/--kind\s+(?:8-K|10-K|10-Q)\b/iu.test(mdText),
        "INVALID_FILINGS_KIND_FLAG",
        `skills/${skillId}/${rel}`,
        "SEC form types (8-K/10-K/10-Q) live on formType; never pass them to --kind.",
      );
      check(
        !/--(?:forms|tickers|domains|types|status)\s+(?!-)[^\s,\n`"]+\s+(?!--|[|>`"\n])[A-Za-z0-9<]/u.test(mdText),
        "SPACE_SEPARATED_STRING_ARRAY",
        `skills/${skillId}/${rel}`,
        "Named string_array flags (--forms, --tickers, --domains, --types, --status) must use comma-separated values with no spaces.",
      );
      check(
        !RETIRED_CLI_COMMAND_PATTERN.test(mdText),
        "RETIRED_CLI_COMMAND",
        `skills/${skillId}/${rel}`,
        "Retired or fabricated OpenCLI commands (cbk filings scan, cbk filings risk-diff) must not appear.",
      );
      for (const retiredUrl of RETIRED_WEB_INSTALL_SCRIPT_URLS) {
        check(
          !mdText.includes(retiredUrl),
          "PLATFORM_CLI_INSTALL_ENDPOINT",
          `skills/${skillId}/${rel}`,
          `Skill documentation must not retain retired Web CLI install endpoint ${retiredUrl}.`,
        );
      }
    }

    const evalPath = path.join(skillsRoot, skillId, "evals", "trigger_cases.json");
    check(
      existsSync(evalPath),
      "SKILL_TRIGGER_EVALS",
      `skills/${skillId}/evals/trigger_cases.json`,
      `Skill ${skillId} must include trigger evaluation cases.`,
    );
    if (existsSync(evalPath)) {
      const evalData = load(evalPath);
      check(
        evalData.skill === skillId
          && Array.isArray(evalData.positive) && evalData.positive.length > 0
          && Array.isArray(evalData.negative) && evalData.negative.length > 0
          && Array.isArray(evalData.neighboring) && evalData.neighboring.length > 0
          && Array.isArray(evalData.adversarial) && evalData.adversarial.length > 0,
        "SKILL_TRIGGER_EVAL_SETS",
        `skills/${skillId}/evals/trigger_cases.json`,
        `Skill ${skillId} trigger cases must include non-empty positive, negative, neighboring, and adversarial sets.`,
      );
    }
  }

  for (const docRel of [
    "INSTALL.md",
    "README.md",
    "ARCHITECTURE.md",
    ...filesUnder(platformsRoot).filter((f) => f.endsWith(".md")).map((f) => `platforms/${f}`),
  ]) {
    const docPath = path.join(pluginRoot, docRel);
    if (!existsSync(docPath)) continue;
    const docText = readFileSync(docPath, "utf-8");
    check(
      !RETIRED_CLI_COMMAND_PATTERN.test(docText),
      "RETIRED_CLI_COMMAND",
      docRel,
      "Retired or fabricated OpenCLI commands (cbk filings scan, cbk filings risk-diff) must not appear.",
    );
    if (!docRel.startsWith("platforms/")) {
      for (const retiredUrl of RETIRED_WEB_INSTALL_SCRIPT_URLS) {
        check(
          !docText.includes(retiredUrl),
          "PLATFORM_CLI_INSTALL_ENDPOINT",
          docRel,
          `Plugin documentation must not retain retired Web CLI install endpoint ${retiredUrl}.`,
        );
      }
    }
  }

  for (const rootReadme of ["README.md", "README.zh-CN.md"]) {
    const readmePath = path.join(repositoryRoot, rootReadme);
    if (!existsSync(readmePath)) continue;
    const readmeText = readFileSync(readmePath, "utf-8");
    for (const retiredUrl of RETIRED_WEB_INSTALL_SCRIPT_URLS) {
      check(
        !readmeText.includes(retiredUrl),
        "PLATFORM_CLI_INSTALL_ENDPOINT",
        rootReadme,
        `Repository README must not retain retired Web CLI install endpoint ${retiredUrl}.`,
      );
    }
  }

  const queryBody = readFileSync(path.join(skillsRoot, "query-cuebook", "SKILL.md"), "utf-8");
  check(
    queryBody.includes("cbk schema")
      && queryBody.includes("> /tmp/")
      && queryBody.includes("cbk filings list")
      && queryBody.includes("cbk assets lockup")
      && queryBody.includes("cbk calendar ipo")
      && queryBody.includes("cbk watch compile")
      && queryBody.includes("exit 10")
      && queryBody.includes("read-only"),
    "QUERY_CUEBOOK_CONTRACT",
    "skills/query-cuebook/SKILL.md",
    "query-cuebook must cover dynamic cbk schema lookup, /tmp JSON redirection, cbk filings list, cbk assets lockup, cbk calendar ipo, cbk watch compile, read-only defaults, and exit-10 write gating.",
  );

  const variantBody = readFileSync(path.join(skillsRoot, "variant-hunter", "SKILL.md"), "utf-8");
  check(
    variantBody.includes("cbk pack +variant")
      && variantBody.includes("cbk scout web")
      && variantBody.includes("cbk kol stances")
      && variantBody.includes("cbk assets financials")
      && variantBody.includes("cbk assets lockup")
      && variantBody.includes("cbk filings list")
      && variantBody.includes("cbk smart insiders")
      && variantBody.includes("--non-plan-only")
      && variantBody.includes("cbk market flow")
      && variantBody.includes("cbk scout odds")
      && variantBody.includes("cbk watch compile")
      && variantBody.includes("citations"),
    "VARIANT_HUNTER_CONTRACT",
    "skills/variant-hunter/SKILL.md",
    "variant-hunter must collide consensus (pack +variant, scout web, kol stances) against primary facts (assets financials, assets lockup, filings list, non-plan smart insiders, market flow, scout odds) and compile watch sentinels via cbk watch compile with citations.",
  );

  const chainBody = readFileSync(path.join(skillsRoot, "chain-dispersion", "SKILL.md"), "utf-8");
  check(
    chainBody.includes("cbk assets chain")
      && chainBody.includes("cbk assets profile")
      && chainBody.includes("themes[].purity")
      && chainBody.includes("revenueSharePct")
      && chainBody.includes("`pure`")
      && chainBody.includes("`meaningful`")
      && chainBody.includes("cbk market quote")
      && chainBody.includes("cbk market flow")
      && chainBody.includes("cbk smart holders")
      && chainBody.includes("citations"),
    "CHAIN_DISPERSION_CONTRACT",
    "skills/chain-dispersion/SKILL.md",
    "chain-dispersion must expand cbk assets chain, verify themes[].purity (pure/meaningful) and revenueSharePct via cbk assets profile, and screen laggards via market quote, market flow, and smart holders.",
  );

  const morningBody = readFileSync(path.join(skillsRoot, "morning-desk-brief", "SKILL.md"), "utf-8");
  check(
    morningBody.includes("cbk me watchlist")
      && morningBody.includes("cbk filings list")
      && morningBody.includes("formType")
      && morningBody.includes("8-K")
      && morningBody.includes("cbk smart insiders")
      && morningBody.includes("--non-plan-only")
      && morningBody.includes("cbk kol shifts")
      && morningBody.includes("cbk calendar upcoming")
      && morningBody.includes("ipo_lockup")
      && morningBody.includes("token_unlock")
      && morningBody.includes("cbk assets lockup")
      && morningBody.includes("cbk calendar macro")
      && morningBody.includes("citations"),
    "MORNING_DESK_BRIEF_CONTRACT",
    "skills/morning-desk-brief/SKILL.md",
    "morning-desk-brief must sweep me watchlist, overnight filings list filtered by formType == 8-K, non-plan smart insiders, kol shifts, calendar upcoming (including ipo_lockup/token_unlock), assets lockup supply checks, and calendar macro.",
  );

  const portfolioBody = readFileSync(path.join(skillsRoot, "portfolio-watch", "SKILL.md"), "utf-8");
  const portfolioScript = path.join(skillsRoot, "portfolio-watch", "scripts", "portfolio_watch.mjs");
  const portfolioScriptBody = existsSync(portfolioScript) ? readFileSync(portfolioScript, "utf-8") : "";
  check(
    portfolioBody.includes("scripts/portfolio_watch.mjs init")
      && portfolioBody.includes("scripts/portfolio_watch.mjs baseline")
      && portfolioBody.includes("scripts/portfolio_watch.mjs remember")
      && portfolioBody.includes("scripts/portfolio_watch.mjs poll")
      && portfolioBody.includes("scripts/portfolio_watch.mjs ack")
      && portfolioBody.includes("scripts/portfolio_watch.mjs notify --channel telegram")
      && portfolioBody.includes("cbk assets profile")
      && portfolioBody.includes("cbk filings list")
      && portfolioBody.includes("cbk smart insiders")
      && portfolioBody.includes("--non-plan-only")
      && portfolioBody.includes("cbk kol stances")
      && portfolioBody.includes("cbk calendar macro")
      && portfolioBody.includes("cbk market quote")
      && portfolioBody.includes("cbk market technicals")
      && portfolioBody.includes("cbk assets financials")
      && portfolioBody.includes("cbk scout cues")
      && portfolioBody.includes("--heavy-daily-budget")
      && portfolioBody.includes("watchpoints")
      && portfolioBody.includes("Do not include source links")
      && portfolioBody.includes("references/alert-playbook.md")
      && portfolioBody.includes("references/scheduling-and-delivery.md")
      && portfolioBody.includes("Never ask the user to paste a bot token"),
    "PORTFOLIO_WATCH_CONTRACT",
    "skills/portfolio-watch/SKILL.md",
    "portfolio-watch must drive the bundled helper (init, baseline, remember, poll, ack, notify), build its cold start from profile, financials, technicals, filings, non-plan insiders, aggregate stances, macro, and quotes, judge increments against stored watchpoints, budget scout cues, omit source links, link its playbook and scheduling references, and keep messaging tokens out of the conversation.",
  );
  check(
    portfolioScriptBody.length > 0
      && !/\["(?:pack|scout)",\s*"(?:\+?ticker|\+?story|\+?variant|web|odds)"/u.test(portfolioScriptBody)
      && !/\["kol",\s*"shifts"/u.test(portfolioScriptBody)
      && !/sourceUrl/u.test(portfolioScriptBody)
      && portfolioScriptBody.includes("DEFAULT_HEAVY_DAILY_BUDGET")
      && !/cbk_(?:at|rt|pat)_/u.test(portfolioScriptBody),
    "PORTFOLIO_WATCH_HELPER",
    "skills/portfolio-watch/scripts/portfolio_watch.mjs",
    "The portfolio-watch helper must exist, keep pack and scout web/odds out of the recurring sweep, budget scout cues per day, relay neither individual commentator shifts nor source URLs, and never reference Cuebook token prefixes.",
  );

  // 6. Release manifest, Hermes well-known index, and bundled plugin assets.
  const publicReleaseManifestPath = path.join(publicSkillsRoot, "release-manifest.json");
  check(
    existsSync(publicReleaseManifestPath),
    "PLUGIN_RELEASE_MANIFEST",
    "public-skills/release-manifest.json",
    "Generated public Skill manifest is missing.",
  );
  const publicReleaseManifest = existsSync(publicReleaseManifestPath)
    ? load(publicReleaseManifestPath)
    : {};
  check(
    publicReleaseManifest.schema_version === "cuebook-release-skills-manifest-v2",
    "PLUGIN_RELEASE_MANIFEST_VERSION",
    "public-skills/release-manifest.json.schema_version",
    "Public Skill manifest must use the v2 release contract.",
  );
  check(
    publicReleaseManifest.discovery_budget?.within_budget === true
      && publicReleaseManifest.discovery_budget?.public_skill_count === 5,
    "PLUGIN_DISCOVERY_BUDGET",
    "public-skills/release-manifest.json.discovery_budget",
    "Public Skill discovery metadata must contain 5 Skills within the discovery byte budget.",
  );

  const hermesIndexPath = path.join(publicSkillsRoot, "index.json");
  const expectedHermesIndexSchemaRef = "./hermes-skills-index-v1.schema.json";
  const hermesIndexSchemaPath = path.join(assetsRoot, "hermes-skills-index-v1.schema.json");
  check(
    existsSync(hermesIndexPath),
    "HERMES_INDEX",
    "public-skills/index.json",
    "The generated Hermes well-known Skills index is missing.",
  );
  check(
    index.hermes_skills_index_schema_ref === expectedHermesIndexSchemaRef
      && existsSync(hermesIndexSchemaPath),
    "HERMES_INDEX_SCHEMA",
    "assets/hermes-skills-index-v1.schema.json",
    "The Hermes well-known Skills index schema reference or file is missing.",
  );
  const hermesIndex = existsSync(hermesIndexPath) ? load(hermesIndexPath) : {};
  if (existsSync(hermesIndexSchemaPath)) {
    const hermesIndexSchema = load(hermesIndexSchemaPath);
    for (const schemaError of validateInstance(hermesIndex, hermesIndexSchema)) {
      errors.push({
        code: schemaError.code,
        path: `public-skills/index.json:${schemaError.path}`,
        message: schemaError.message,
      });
    }
  }
  const hermesIndexSkills = Array.isArray(hermesIndex.skills) ? hermesIndex.skills : [];
  check(
    deepEqualPy(
      hermesIndexSkills.map((skill) => skill?.name),
      index.public_entrypoints ?? [],
    ),
    "HERMES_INDEX_SKILL_SET",
    "public-skills/index.json.skills",
    "The well-known index must preserve the canonical five public Skills order and set.",
  );
  const releaseBundlesByName = new Map(
    (publicReleaseManifest.bundles ?? []).map((bundle) => [bundle.skill, bundle]),
  );
  for (const skill of hermesIndexSkills) {
    if (!isDict(skill) || typeof skill.name !== "string") continue;
    const bundleRoot = path.join(publicSkillsRoot, skill.name);
    check(
      deepEqualPy(skill.files, filesUnder(bundleRoot)),
      "HERMES_INDEX_FILE_SET",
      `public-skills/index.json.skills.${skill.name}.files`,
      "Every well-known Skill entry must enumerate its complete generated bundle.",
    );
    check(
      skill.content_sha256 === releaseBundlesByName.get(skill.name)?.content_sha256,
      "HERMES_INDEX_CONTENT_HASH",
      `public-skills/index.json.skills.${skill.name}.content_sha256`,
      "The well-known Skill digest must match the release manifest.",
    );
  }
  check(
    publicReleaseManifest.hermes_well_known_index?.schema_version === hermesIndex.schema_version
      && publicReleaseManifest.hermes_well_known_index?.skill_count === 5
      && publicReleaseManifest.hermes_well_known_index?.file_count
        === hermesIndexSkills.reduce(
          (total, skill) => total + (Array.isArray(skill?.files) ? skill.files.length : 0),
          0,
        ),
    "HERMES_INDEX_MANIFEST",
    "public-skills/release-manifest.json.hermes_well_known_index",
    "The release manifest must summarize the generated well-known index exactly.",
  );

  // 7. Version & runtime compatibility alignment.
  const manifestVersion = String(manifest.version || "").split("+")[0];
  check(
    manifestVersion === index.plugin_version,
    "PLUGIN_VERSION",
    "plugin-index-v1.json.plugin_version",
    "Plugin index and manifest release versions differ.",
  );
  check(
    runtimeCompatibility.plugin_version === manifestVersion
      && runtimeCompatibility.catalog_version === index.catalog_version
      && opencliContract.catalog_version === index.catalog_version,
    "RUNTIME_COMPATIBILITY_VERSION",
    "runtime-compatibility-v1.json",
    "Runtime compatibility and OpenCLI contract versions must match the Plugin and catalog versions.",
  );
  check(
    runtimeCompatibility.public_skills?.count === 5
      && runtimeCompatibility.public_skills?.version_source === "plugin_bundle"
      && runtimeCompatibility.public_skills?.active_session === "pinned"
      && runtimeCompatibility.public_skills?.updated_package === "next_host_reload",
    "RUNTIME_SKILL_ACTIVATION",
    "runtime-compatibility-v1.json.public_skills",
    "Public Skills must report count 5, inherit the Plugin version, and activate on next host reload.",
  );
  check(
    runtimeCompatibility.cli?.binary === "cbk"
      && runtimeCompatibility.cli?.minimum_cli_version === "0.3.0"
      && runtimeCompatibility.cli?.install_confirmation_required === true
      && runtimeCompatibility.cli?.split_flow_auth === true
      && runtimeCompatibility.cli?.write_confirmation_exit_code === 10,
    "RUNTIME_CLI_POLICY",
    "runtime-compatibility-v1.json.cli",
    "Runtime compatibility CLI policy must require cbk >= 0.3.0, install confirmation, Split-Flow auth, and exit-10 write gating.",
  );
  check(
    runtimeCompatibility.updates?.actor === "host"
      && runtimeCompatibility.updates?.agent_exposure === "metadata_only"
      && runtimeCompatibility.updates?.compatible_package === "host_managed"
      && runtimeCompatibility.updates?.capability_expansion === "user_confirmation"
      && runtimeCompatibility.updates?.major_version_change === "user_confirmation"
      && runtimeCompatibility.updates?.silent_reauthentication === false,
    "RUNTIME_UPDATE_POLICY",
    "runtime-compatibility-v1.json.updates",
    "Updates are host-owned; permission expansion and major changes require confirmation and never silent reauthentication.",
  );

  for (const bundle of publicReleaseManifest.bundles ?? []) {
    check(
      /^[0-9a-f]{64}$/u.test(bundle.content_sha256 ?? ""),
      "PUBLIC_BUNDLE_CONTENT_HASH",
      `public-skills/release-manifest.json.bundles.${bundle.skill}.content_sha256`,
      "Every generated public Skill bundle must carry a deterministic content sha256.",
    );
    for (const [assetName, canonicalPayload] of [
      ["runtime-compatibility-v1.json", runtimeCompatibility],
      ["distribution-channel-v1.json", distribution],
    ]) {
      const bundledAssetPath = path.join(
        publicSkillsRoot,
        bundle.skill,
        "assets",
        "plugin",
        assetName,
      );
      check(
        (bundle.plugin_assets ?? []).includes(assetName) && existsSync(bundledAssetPath),
        "PUBLIC_BUNDLE_REQUIRED_ASSET",
        `public-skills/${bundle.skill}/assets/plugin/${assetName}`,
        `Every generated public Skill must carry ${assetName} in assets/plugin/.`,
      );
      if (existsSync(bundledAssetPath)) {
        check(
          deepEqualPy(load(bundledAssetPath), canonicalPayload),
          "PUBLIC_BUNDLE_ASSET_DRIFT",
          `public-skills/${bundle.skill}/assets/plugin/${assetName}`,
          `Bundled ${assetName} differs from the canonical Plugin manifest.`,
        );
      }
    }
  }

  // 8. Distribution channel invariants.
  const selectedDistribution = DISTRIBUTION_CHANNELS[distribution.channel];
  check(
    Boolean(selectedDistribution),
    "DISTRIBUTION_CHANNEL",
    "distribution-channel-v1.json.channel",
    "Cuebook distribution channel must be production or development.",
  );
  if (selectedDistribution) {
    for (const field of ["schema_version", "channel", "web_origin", "install_script_url", "skills_base_url"]) {
      check(
        distribution[field] === selectedDistribution[field],
        "DISTRIBUTION_CHANNEL",
        `distribution-channel-v1.json.${field}`,
        `Distribution ${field} must match the closed ${selectedDistribution.channel} channel configuration.`,
      );
    }
    check(
      distribution.mcp_url === undefined,
      "DISTRIBUTION_RETIRED_MCP_URL",
      "distribution-channel-v1.json.mcp_url",
      "Retired mcp_url field must not appear in distribution-channel-v1.json.",
    );
  }

  return {
    valid: !errors.length,
    errors,
    stats: {
      skill_count: skillDirs.size,
      public_skill_count: publicSkillDocs.length,
      public_metadata_bytes: norm(publicReleaseManifest.discovery_budget?.public_metadata_bytes),
      catalog_version: norm(index.catalog_version),
      cli_scope_count: (opencliContract.scopes ?? []).length,
      cli_method_count: methods.length,
      platform_guide_count: platformGuideFiles.size,
    },
  };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args[0] ?? "").startsWith("-")) {
    process.stderr.write("usage: validate_cuebook_plugin.mjs [plugin_root]\n");
    process.exit(2);
  }
  const pluginRoot = path.resolve(args[0] ?? path.resolve(SCRIPT_DIR, ".."));
  const result = validate(pluginRoot);
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  process.exit(result.valid ? 0 : 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  main();
}
