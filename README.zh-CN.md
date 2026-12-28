<p align="center">
  <a href="https://cuebook.app">
    <img
      src="https://cuebook.app/marketing/og-card.jpg"
      width="200"
      alt="Cuebook"
    />
  </a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<h1 align="center">Cuebook Skills — 面向 AI Agent 的机构级投研与市场情报</h1>

<p align="center"><strong>基于零依赖薄壳动态 CLI（`cbk`）打造五个高信噪比公开 Agent Skills。</strong></p>

<p align="center">
  <strong><a href="plugins/cuebook/INSTALL.md">让 AI Agent 安装</a></strong> ·
  <a href="plugins/cuebook/platforms/README.md">选择平台</a> ·
  <a href="https://github.com/cuebook-public/cuebook-cli">Cuebook CLI (`cbk`)</a>
</p>

Cuebook Skills 通过薄壳动态 CLI（`cbk >= 0.3.0`）向 AI 编程与研究助手开放实时行情、美股/ETF 期权链与跨资产做空/FTD 数据、ETF 申赎流向、加密永续衍生品与 DeFi/CEX/Hyperliquid 链上巨鲸指标、SEC XBRL 标准化财务数据与业绩指引/预期修订/电话会全文、美股多因子筛选与可比公司估值/Form D 一级市场私企检索、美股 IPO 锁定期与主流 Crypto 代币解锁时间表、公司公告与 10-K 产业链图谱、13F 机构与高管 Form 4 / Form 144 披露、KOL 历史胜率、结构化市场机会、Polymarket 赔率、ALFRED 宏观修正链与联储 Nowcast、个人关注/自选列表及盯盘规则编译等能力；所有最新业务域、命令、参数与权限范围均由服务端公开目录 `/api/v1/cli/catalog`（`cbk schema --json`）实时动态下发。已退役的远程 `/mcp` 连接器与浏览器重渲染依赖已全面移除。

## 五个公开 Skill

| Skill | 核心工作流 | 写入边界 |
| --- | --- | --- |
| `query-cuebook` | 核心底座入口：环境与版本检查、通过 `/api/v1/cli/catalog`（`cbk schema --json`）实时动态发现全部能力与参数、`/tmp/*.json` 大载荷落盘与通用写门禁保护 | 默认只读；凡目录中 `risk !== "read"` 的写操作须获用户确认后带 `--yes` |
| `variant-hunter` | 预期差深挖工作流：先通过 `cbk pack +variant`、`cbk scout web`、`cbk kol stances` 梳理市场主流共识，再与 `cbk assets financials`、`cbk assets guidance` / `assets estimates`、`cbk assets lockup`（跨资产筹码解锁冲击度、条件触发价距离、`Form 144` / `8-K` 豁免）、`cbk market options` / `market short`、`cbk market derivatives` / `assets onchain` / `smart onchain`、`cbk filings list` / `filings transcripts`、`cbk smart insiders --non-plan-only` / `smart form144`、`cbk market flow`、`cbk scout odds` 一手事实对撞，输出带 `citations` 的 Variant View Desk Note 与只读 `cbk watch compile` 风控哨兵草案 | 默认只读（若用户要求激活哨兵，受 `exit 10` `--yes` 确认门禁保护） |
| `chain-dispersion` | 10-K 产业链传导工作流：基于 `cbk assets chain` 展开实锤客户/供应商/竞争对手与企业持股关系，通过 `cbk assets profile` 核验 `themes[].purity`（`pure` / `meaningful`）与营收敞口，并结合 `cbk market quote`、`cbk assets comps`、`cbk market flow`、`cbk smart holders` 与 `cbk filings list` 筛选高绑定滞涨二阶标的 | 纯只读 |
| `morning-desk-brief` | 盘前晨报工作流：扫描 `cbk me watchlist` 盘前报价、加密 CEX/Hyperliquid 链上巨鲸与隔夜爆仓（`cbk smart onchain`、`cbk market derivatives`、`cbk assets onchain`）、昨夜 `cbk filings list` 公告（按 `formType == "8-K"` 筛选）与 `cbk smart insiders` / `cbk smart form144` 非计划披露、`cbk kol shifts` 立场反转，以及 `cbk calendar upcoming`（含 7 日内 `ipo_lockup` / `token_unlock` 双日期排雷 + `cbk assets lockup` 阶梯回滚核查）和 `cbk calendar macro` 今日日程 | 纯只读 |
| `portfolio-watch` | 持仓陪跑工作流：用户说出持仓（数量、成本可选）、检查频率和通知方式（对话框、自己的 Telegram bot，或宿主自带的 Telegram / WhatsApp 通道），第一次先用 `cbk assets profile` / `assets financials` / `assets chain`、`cbk market technicals` / `market flow`、`cbk smart holders` / `smart insiders`、`cbk filings list` 和 `cbk kol stances` 多空人数讲清每个仓位的现状，并和用户定下要盯的判断点；之后按频率把新的公告、内部人交易、价格和关键价位、多空与资金变化、宏观数据，以及限量的 `cbk scout cues` 事件报道拿来对照，只在影响到某个仓位或判断点时提醒，同一件事不重复 | 对 Cuebook 纯只读；持仓、现状卡片与已读账本只存在本机 |

## 渠道隔离与安全门禁

- **双渠道感知**：每个公开 Skill 均内置 `assets/plugin/distribution-channel-v1.json`。生产分支 `main` 指向 `https://cuebook.app`，非生产渠道按清单中的 `web_origin` 自动携带 `--server <web_origin>`。
- **严禁静默安装**：当未安装 `cbk` 或版本低于 `0.3.0` 时，Agent 先向用户展示官方安装脚本 `curl -fsSL <install_script_url> | sh`，获得一次明确确认后才执行安装。
- **零秘密泄露 Split-Flow 登录**：遇到 `exit 2`（`CLI_AUTH_REQUIRED`）时，Agent 执行 `cbk auth login --no-wait --json`，仅把 `verificationUrl` 和 8 位 `userCode` 交给用户在网页确认（如需开通 Pro 月付/季付/年付，可在同一 `/cli/auth` 页面使用稳定币 USDC/USDT 完成链上支付并即时解锁）；用户确认后再执行 `cbk auth login --complete --json`，全程不暴露 `deviceCode` 或 Token。
- **只读默认与 `exit 10` 写入确认门禁**：所有目录方法以 `/api/v1/cli/catalog` 返回的 `risk` 字段为准——默认优先调用只读方法（`risk: "read"`），任何非只读方法（如 `"write"`）未传 `--yes` 时强制以 `exit 10`（`CONFIRMATION_REQUIRED`）阻断，必须获用户明确确认后才可执行。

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
--ref v0.9.25
```

支持平台包括 Codex、Claude Code、Cursor、Hermes Agent、OpenClaw 以及通用 Agent Skills 宿主，详见 [平台说明](plugins/cuebook/platforms/README.md)。

## 开发与验证

规范源位于 `plugins/cuebook/skills/`；`skills/` 与 `plugins/runtime/cuebook/` 为构建生成物，请勿手工修改。

```bash
npm ci
npm run distribution:development # 切换至研发渠道
npm run distribution:production  # main -> https://cuebook.app
npm run check
```

根目录 `README.zh-CN.md` 是仓库唯一允许中文的本地化说明文档；所有规范 Skill、JSON 清单、脚本与生成物均强制纯英文校验（`npm run validate:english`）。
