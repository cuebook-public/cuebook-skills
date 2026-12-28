<p align="center">
  <a href="https://cuebook.app">
    <img
      src="https://cuebook.app/marketing/og-card.jpg"
      width="720"
      alt="Cuebook — Every trade starts with a Cue"
    />
  </a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<h1 align="center">Cuebook Skills</h1>

<p align="center">
  <strong>面向 AI 编程与研究 Agent 的机构级投研工作流集合。</strong><br/>
  基于零依赖薄壳动态 CLI（<code>cbk</code>）构建的五个高信噪比公开 Agent Skills
</p>

<p align="center">
  <a href="https://github.com/cuebook-public/cuebook-skills/releases/tag/v0.9.25"><img alt="Release v0.9.25" src="https://img.shields.io/badge/release-v0.9.25-F6C500?style=flat-square&amp;labelColor=111111" /></a>
  <a href="https://github.com/cuebook-public/cuebook-skills/actions/workflows/quality.yml"><img alt="Quality" src="https://img.shields.io/github/actions/workflow/status/cuebook-public/cuebook-skills/quality.yml?branch=main&amp;style=flat-square&amp;label=quality&amp;labelColor=111111" /></a>
  <img alt="Five public skills" src="https://img.shields.io/badge/public_skills-5-4C6FFF?style=flat-square&amp;labelColor=111111" />
  <img alt="Node.js 22 or newer" src="https://img.shields.io/badge/Node.js-%E2%89%A522-3C873A?style=flat-square&amp;labelColor=111111" />
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-111111?style=flat-square" /></a>
</p>

<p align="center">
  <strong>原生支持宿主</strong><br/>
  <a href="plugins/cuebook/platforms/codex.md"><img alt="Codex" src="https://img.shields.io/badge/Codex-111111?style=flat-square" /></a>
  <a href="plugins/cuebook/platforms/claude-code.md"><img alt="Claude Code" src="https://img.shields.io/badge/Claude_Code-D97757?style=flat-square" /></a>
  <a href="plugins/cuebook/platforms/cursor.md"><img alt="Cursor" src="https://img.shields.io/badge/Cursor-111111?style=flat-square" /></a>
  <a href="plugins/cuebook/platforms/hermes.md"><img alt="Hermes" src="https://img.shields.io/badge/Hermes-6D5CE7?style=flat-square" /></a>
  <a href="plugins/cuebook/platforms/openclaw.md"><img alt="OpenClaw" src="https://img.shields.io/badge/OpenClaw-E85D3F?style=flat-square" /></a>
  <a href="plugins/cuebook/platforms/generic-agent-skills.md"><img alt="Agent Skills" src="https://img.shields.io/badge/Agent_Skills-2B5B84?style=flat-square" /></a>
</p>

<p align="center">
  <a href="plugins/cuebook/INSTALL.md"><strong>让 AI Agent 安装</strong></a> ·
  <a href="#五个公开-skill">五个公开 Skill</a> ·
  <a href="#opencli-数据底座覆盖">数据底座</a> ·
  <a href="#快速安装">快速安装</a> ·
  <a href="plugins/cuebook/platforms/README.md">平台矩阵</a> ·
  <a href="https://github.com/cuebook-public/cuebook-cli">Cuebook CLI (<code>cbk</code>)</a>
</p>

---

Cuebook Skills 基于薄壳动态命令行工具 [Cuebook CLI (`cbk >= 0.3.0`)](https://github.com/cuebook-public/cuebook-cli) 为 AI Agent 提供带一手溯源引用（`citations`）的机构级投研工作流。已退役的远程 `/mcp` 连接器与浏览器重渲染依赖已全面移除，统一收敛为动态目录发现、零密钥泄露登录与写入确认门禁。

## 五个公开 Skill

| Skill | 适用场景 | 核心输入与信号链路 | 写入边界 |
| --- | --- | --- | --- |
| **`query-cuebook`** | 通用数据检索入口与动态能力路由 | 环境自检、通过 `/api/v1/cli/catalog`（`cbk schema --json`）实时发现 10 大业务域命令契约、`/tmp/*.json` 大载荷落盘处理 | 默认只读；写操作受 `exit 10` `--yes` 门禁保护 |
| **`variant-hunter`** | 市场共识 vs. 一手事实「预期差研报」 | 先梳理市场与 KOL 共识（`pack +variant`、`scout web`、`kol stances`），再对撞 SEC 财务、指引与预期修订、IPO/代币解锁、美股/ETF 期权与做空、加密衍生品与链上流向、电话会全文、Form 4/144 及 Polymarket 赔率，并编译 `watch compile` 哨兵草案 | 默认只读（激活哨兵须获 `--yes` 确认） |
| **`chain-dispersion`** | 10-K 产业链二阶传导与滞涨筛选 | 展开 10-K 实锤客户/供应商/竞争对手与企业持股图谱（`assets chain`），核验 `pure` / `meaningful` 主题纯度（`assets profile`），结合可比估值（`assets comps`）、报价、资金流、13F 与公告锁定滞涨标的 | 纯只读 |
| **`morning-desk-brief`** | 三分钟盘前催化剂、聪明钱与解禁晨报 | 扫描自选盘前异动、加密 CEX/Hyperliquid 巨鲸与隔夜爆仓、昨夜 8-K 公告、非计划 Form 4 与 Form 144 披露、KOL 立场反转、7 日内解禁排雷与今日宏观日程 | 纯只读 |
| **`portfolio-watch`** | 持仓定时陪跑与去重异动提醒 | 首次冷启动汇整每个仓位基本面、技术位、筹码与观点并约定盯盘判断点；后续按设定频率巡检增量事件，仅在触及持仓或判断点时通过对话框、Telegram 或 WhatsApp 推送，同一事件绝不重复打扰 | 对 Cuebook 纯只读（持仓与已读账本仅存本机） |

---

## OpenCLI 数据底座覆盖

所有业务域、子命令、参数定义、权限范围与风险等级均由服务端公开目录 **`GET /api/v1/cli/catalog`**（支持 `X-Cuebook-Schema-Version` 与 ETag 协商缓存）实时动态下发：

| 投研维度 | `cbk` 已上线能力矩阵 |
| --- | --- |
| **实时行情与微观结构** | 美股（含盘前/盘后）与加密报价/K 线、关键技术位、主动资金流、美股/ETF 期权链与 GEX 墙、做空比例与 FTD、ETF 及现货加密 ETF 申赎流向、加密永续持仓/费率/爆仓、美股多因子筛选 |
| **财务、披露与产业链** | SEC XBRL 标准化财务、管理层前瞻指引、一致预期修正曲线、分段财报电话会全文、10-K 产业链与企业交叉持股、可比公司估值、SEC Form D 一级市场私企检索对比、IPO 锁定期与代币解锁时间表 |
| **聪明钱、KOL 与市场机会** | 13F 机构持仓、非计划 Form 4 真买卖、Form 144 拟减持通知、国会议员交易、CEX 储备与 Hyperliquid 巨鲸、KOL 结算胜率与立场反转、结构化市场机会（`intuition` / `clues` / `consensus`）、Polymarket 赔率 |
| **催化剂日程、宏观与哨兵** | 财报、解禁解锁、拆股、分红、FDA 与公司事件（含期权隐含波动 `expectedMove`）、美股 IPO 日程、ALFRED 宏观修正链、美联储 GDP/通胀 Nowcast、个人自选/关注列表与盯盘规则编译 |

---

## 快速安装

如需让 AI Agent 在任意宿主上自助引导完成安装与验证，请直接交给它 [INSTALL.md](plugins/cuebook/INSTALL.md)。

### Claude Code

```bash
claude plugin marketplace add cuebook-public/cuebook-skills && claude plugin install cuebook@cuebook
```

### Codex

```bash
codex plugin marketplace add cuebook-public/cuebook-skills
codex plugin add cuebook@cuebook
```

如需固定到可复现的发布快照，可在 marketplace 命令后追加 `--ref v0.9.25`。

### 渠道隔离与安全门禁

- **双渠道感知**：每个公开 Skill 均内置 `assets/plugin/distribution-channel-v1.json`。生产分支 `main` 默认连接 `https://cuebook.app`，非生产分支按清单自动携带 `--server <web_origin>`。
- **严禁静默安装**：未安装 `cbk` 或版本低于 `0.3.0` 时，Agent 先展示官方安装命令 `curl -fsSL <install_script_url> | sh`，获用户明确确认后才执行安装。
- **零密钥泄露 Split-Flow 登录**：遇到 `exit 2`（`CLI_AUTH_REQUIRED`）时，Agent 执行 `cbk auth login --no-wait --json`，仅展示 `verificationUrl` 与 8 位 `userCode` 供用户在网页授权（同一 `/cli/auth` 页面支持 USDC/USDT 稳定币开通 Pro 月付/季付/年付），确认后再执行 `cbk auth login --complete --json`。
- **只读默认与 `exit 10` 写门禁**：目录中任何 `risk !== "read"` 的写方法未传 `--yes` 时强制以 `exit 10`（`CONFIRMATION_REQUIRED`）阻断，必须获用户确认后才可执行。

---

## 支持平台与开发校验

支持平台涵盖 Codex、Claude Code、Cursor、Hermes Agent、OpenClaw 及通用 Agent Skills 宿主，详见 [平台支持矩阵](plugins/cuebook/platforms/README.md)。

规范源位于 `plugins/cuebook/skills/`；`skills/` 与 `plugins/runtime/cuebook/` 为构建生成物，请勿手工直接编辑：

```bash
npm ci
npm run distribution:development # 切换至研发渠道
npm run distribution:production  # main -> https://cuebook.app
npm run check
```

> 根目录 `README.zh-CN.md` 是仓库唯一允许中文的本地化说明文档；所有规范 Skill、JSON 清单、脚本与生成物均受纯英文门禁（`npm run validate:english`）保护。
