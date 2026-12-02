# 10-K Supply-Chain Dispersion Screening Guide

Reference criteria for `chain-dispersion` so second-order ideas separate true fundamental pass-through from false "sympathy" traps.

## 1. Two-Step Linkage & Purity Verification

1. **Relationship Discovery (`cbk assets chain <ANCHOR> --json`)**:
   - Returns SEC 10-K relationship edges: `peerSymbol`, `relationKind` (`supplier`, `customer`, `competitor`), `confidence`, `evidenceText`, `filedAt`, and `source`.
2. **Purity & Revenue Share Verification (`cbk assets profile <PEER> --json`)**:
   - Returns `themes[].purity` and `revenueSharePct` for each candidate peer:
     - **`pure`**: Dedicated upstream/downstream play whose core revenue or margin trajectory directly tracks the anchor's volume, capex, or ASPs. Highest priority for dispersion screening.
     - **`meaningful`**: Material segment exposure (`revenueSharePct`) where an anchor inflection moves consolidated earnings. Second priority; note non-core segment offsets.
     - **Low / Tangential**: Exclude from primary recommendations unless explicitly asked by the user.

## 2. Five-Factor Dispersion Checklist

| Factor | Command | Constructive Catch-Up Signal | Value-Trap Warning |
| --- | --- | --- | --- |
| **10-K Linkage** | `cbk assets chain <ANCHOR>` | Verified `relationKind` (`supplier` / `customer`) with concrete `evidenceText` | Rumored relationship absent from SEC filings |
| **Theme Purity** | `cbk assets profile <PEER>` | `themes[].purity` is `pure` or `meaningful` with material `revenueSharePct` | Diversified conglomerate with negligible exposure |
| **Price Lag** | `cbk market quote <ANCHOR> <PEER_1> <PEER_2>` | Anchor breaks out while peer remains flat or modest despite shared driver | Peer already outperformed anchor on prior sessions |
| **Order Flow** | `cbk market flow <PEER>` | Net institutional accumulation or positive block/flow divergence | Heavy distribution into anchor strength |
| **13F Sponsorship** | `cbk smart holders <PEER>` | Quality institutional ownership stable or adding | Broad institutional exit or distressed holder base |

## 3. Output Discipline
- Cite exact `sourceId`, `sourceType`, and `occurredAtUtc` / `tradingDateEt` from `citations` for every relationship, profile metric, quote, flow reading, and 13F holding.
- State clearly whether transmission benefits the peer (e.g., anchor capex expansion -> upstream equipment supplier) or squeezes the peer (e.g., anchor vertical integration or pricing pressure).
