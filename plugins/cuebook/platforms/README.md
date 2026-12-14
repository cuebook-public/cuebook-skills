# Cuebook Platform Support

For installation, begin with the canonical
[AI-agent installation entrypoint](../INSTALL.md). It selects the distribution
channel, routes to the most specific host guide, and owns the shared live
verification gate.

Cuebook OpenCLI pairs each channel web gateway with the official GitHub Releases
CLI installer:

```text
stable main / production: https://cuebook.app  |  https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh
channel manifest:         plugins/cuebook/distribution-channel-v1.json
```

When `channel === "development"`, read `web_origin` and `install_script_url`
from `distribution-channel-v1.json` and pass `--server <web_origin>` on every
`cbk` invocation. Access/Refresh tokens and static PATs are origin-bound; never
reuse credentials across different origins.

The repository publishes **exactly five self-contained Agent Skills**:

- `query-cuebook` — Core OpenCLI entrypoint, readiness checks, dynamic schema lookup, and all 10 OpenCLI domains
- `variant-hunter` — Consensus vs primary-fact Variant View Desk Note + supply-overhang audit & compiled watch sentinel drafts
- `chain-dispersion` — SEC 10-K `pure`/`meaningful` value-chain transmission & second-order laggard screen
- `morning-desk-brief` — Pre-market watchlist, overnight 8-K, non-plan insider, KOL reversal, supply-unlock, and macro brief
- `portfolio-watch` — Holdings companion: a cold-start briefing with watchpoints per position, then recurring checks with deduplicated alerts in chat, Telegram, or a host-native channel

## Support matrix

| Host | Agent Skills | `cbk` Shell Execution | Distribution | Current evidence |
| --- | --- | --- | --- | --- |
| [Codex app and Codex CLI](codex.md) | Yes (4) | Yes | Cuebook Plugin (`plugins/runtime/cuebook`) | Package & OpenCLI contract validated; live check scheduled |
| [Claude Code](claude-code.md) | Yes (4) | Yes | Native Claude Code marketplace | Package & OpenCLI contract validated; live check scheduled |
| [Cursor editor and CLI](cursor.md) | Yes (4) | Yes | Built `skills/` bundles | Static bundle & CLI contract validated |
| [Hermes Agent](hermes.md) | Yes (4) | Yes | Verified well-known `skills/index.json` bundles | Well-known installer & SHA-256 lock verified |
| [OpenClaw](openclaw.md) | Yes (4) | Yes | Codex-compatible `plugins/runtime/cuebook` bundle | Static bundle structure validated |
| [Generic Agent Skills clients](generic-agent-skills.md) | Yes (4) | Host-dependent | Built `skills/` bundles | Spec conformance & closure validated |

Pure remote-MCP-only hosts without Agent Skills and local shell execution
(`chatgpt`, `claude-desktop`, `grok`, `generic-mcp`) were retired with the
legacy `/mcp` connector.

## Host adapter contract

`plugins/runtime/cuebook/` is the canonical portable Plugin root. It owns the
generated five-Skill `skills/` directory, `distribution-channel-v1.json`,
OpenCLI contract metadata, and the native Codex and Claude manifests (without
any `.mcp.json` binding). Every generated Skill bundle also embeds
`assets/plugin/distribution-channel-v1.json` and
`assets/plugin/runtime-compatibility-v1.json` so standalone `skills/<name>/`
installations remain channel-aware.

An adapter must never copy unbuilt source files manually, expose more or fewer
than the five public Skills, silently run `install.sh` without user
confirmation, or store `cbk` tokens outside `~/.config/cuebook/`. Compatible
same-major updates use the host's native update path; major or capability-tier
changes require explicit user confirmation.

## Live verification gate

The canonical [live verification gate](../INSTALL.md#live-verification-gate)
governs maintainers qualifying a named or generic host adapter. Ordinary user
installation ends at the quick path in `INSTALL.md`.

## References

- [Cuebook CLI repository](https://github.com/cuebook-public/cuebook-cli)
- [Agent Skills specification](https://agentskills.io/specification)
