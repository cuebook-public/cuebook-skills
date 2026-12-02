<p align="center">
  <a href="https://cuebook.app">
    <img
      src="https://raw.githubusercontent.com/cuebook-public/cuebook-cli/main/assets/cuebook-cli-logo.png"
      width="200"
      alt="Cuebook"
    />
  </a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<h1 align="center">Cuebook Skills — 面向 AI Agent 的机构级投研与市场情报</h1>

<p align="center"><strong>基于零依赖薄壳动态 CLI（`cbk`）打造四个高信噪比公开 Agent Skills。</strong></p>

<p align="center">
  <strong><a href="plugins/cuebook/INSTALL.md">让 AI Agent 安装</a></strong> ·
  <a href="plugins/cuebook/platforms/README.md">选择平台</a> ·
  <a href="https://github.com/cuebook-public/cuebook-cli">Cuebook CLI (`cbk`)</a>
</p>

Cuebook Skills 通过薄壳动态 CLI（`cbk >= 0.2.0`）向 AI 编程与研究助手开放实时行情、SEC EDGAR 原文扫描、10-K 产业链图谱、13F 机构与高管 Form 4 非计划真买卖、KOL 历史胜率、Polymarket 赔率、个人自选列表与盯盘编译能力。已退役的远程 `/mcp` 连接器与浏览器重渲染依赖已全面移除。

## 四个公开 Skill

| Skill | 核心工作流 | 写入边界 |
| --- | --- | --- |
| `query-cuebook` | 核心底座入口：环境与版本检查、`cbk schema [domain]` 动态参数查询、`/tmp/*.json` 大载荷落盘、10 大业务域检索与受门禁保护的盯盘管理 | 默认只读；`watch create/stop` 须经用户明确确认后加 `--yes` |
| `variant-hunter` | 预期差深挖工作流：先通过 `cbk pack +variant`、`cbk scout web`、`cbk kol stances` 梳理市场主流共识，再与 `cbk filings scan`、`cbk smart insiders`、`cbk market flow`、`cbk scout odds` 一手事实对撞，输出带 `citations` 的 Variant View Desk Note 与 `cbk watch compile` 证伪条件 | 默认只读 |
| `chain-dispersion` | 10-K 产业链传导工作流：基于 `cbk assets chain` 展开实锤客户/供应商/竞争对手关系，通过 `cbk assets profile` 核验 `themes[].purity`（`pure` / `meaningful`）与营收敞口，并结合 `cbk market quote`、`cbk market flow` 与 `cbk smart holders` 筛选高绑定滞涨二阶标的 | 纯只读 |
| `morning-desk-brief` | 盘前晨报工作流：扫描 `cbk me watchlist` 盘前报价、昨夜 `cbk filings list` 公告（按 `formType == "8-K"` 筛选）与 `cbk smart insiders` 非计划真买卖、`cbk kol shifts` 立场反转及 `cbk calendar upcoming` / `cbk calendar macro` 今日日程 | 纯只读 |

## 渠道隔离与安全门禁

- **双渠道感知**：每个公开 Skill 均内置 `assets/plugin/distribution-channel-v1.json`。生产分支 `main` 指向 `https://cuebook.app`，研发分支 `dev` 指向 `https://cuebook.xyz`（`development` 渠道下所有 `cbk` 命令自动携带 `--server https://cuebook.xyz`）。
- **严禁静默安装**：当未安装 `cbk` 或版本低于 `0.2.0` 时，Agent 先向用户展示官方安装脚本 `curl -fsSL <install_script_url> | sh`，获得一次明确确认后才执行安装。
- **零秘密泄露 Split-Flow 登录**：遇到 `exit 2`（`CLI_AUTH_REQUIRED`）时，Agent 执行 `cbk auth login --no-wait --json`，仅把 `verificationUrl` 和 8 位 `userCode` 交给用户在网页确认（如需开通 Pro 月付/季付/年付，可在同一 `/cli/auth` 页面使用稳定币 USDC/USDT 完成链上支付并即时解锁）；用户确认后再执行 `cbk auth login --complete --json`，全程不暴露 `deviceCode` 或 Token。
- **退出码 `10` 写确认门禁**：`cbk watch create` 与 `cbk watch stop` 未带 `--yes` 时直接本地返回 `exit 10`（`confirmation_required`）；获得用户确认后才加 `--yes` 执行，且非只读写请求绝不自动重试。

## 快速安装

### Claude Code

```bash
claude plugin marketplace add cuebook-public/cuebook-skills && claude plugin install cuebook@cuebook
```

### Codex

```bash
codex plugin marketplace add cuebook-public/cuebook-skills
codex plugin add cuebook@cuebook
```

如需固定到可复现版本，可在 marketplace 命令后加：

```bash
--ref v0.9.23
```

支持平台包括 Codex、Claude Code、Cursor、Hermes Agent、OpenClaw 以及通用 Agent Skills 宿主，详见 [平台说明](plugins/cuebook/platforms/README.md)。

## 开发与验证

规范源位于 `plugins/cuebook/skills/`；`skills/` 与 `plugins/runtime/cuebook/` 为构建生成物，请勿手工修改。

```bash
npm ci
npm run distribution:development # dev -> https://cuebook.xyz
npm run distribution:production  # main -> https://cuebook.app
npm run check
```

根目录 `README.zh-CN.md` 是仓库唯一允许中文的本地化说明文档；所有规范 Skill、JSON 清单、脚本与生成物均强制纯英文校验（`npm run validate:english`）。
