# 10-K Supply-Chain Dispersion Screening Guide

Reference criteria for `chain-dispersion` so second-order ideas separate true fundamental pass-through from false "sympathy" traps.

## 1. Purity Tier Filtering (`cbk assets chain`)

- **`pure`**: Dedicated upstream/downstream play whose core revenue or margin trajectory directly tracks the anchor's volume, capex, or ASPs. Highest priority for dispersion screening.
- **`meaningful`**: Material segment exposure disclosed in SEC 10-K/10-Q filings where an anchor inflection moves consolidated earnings. Second priority; note non-core segment offsets.
- **Low / Tangential**: Exclude from primary recommendations unless explicitly asked by the user.

## 2. Four-Factor Dispersion Checklist

| Factor | Command | Constructive Catch-Up Signal | Value-Trap Warning |
| --- | --- | --- | --- |
| **Linkage & Purity** | `cbk assets chain <ANCHOR>` | Verified 10-K supplier/customer with `pure` or `meaningful` purity | Rumored relationship absent from SEC filings |
| **Price Lag** | `cbk market quote <ANCHOR> <PEERS...>` | Anchor breaks out while peer remains flat or modest despite shared driver | Peer already outperformed anchor on prior sessions |
| **Order Flow** | `cbk market flow <PEER>` | Net institutional accumulation or positive block/flow divergence | Heavy distribution into anchor strength |
| **13F Sponsorship** | `cbk smart holders <PEER>` | Quality institutional ownership stable or adding | Broad institutional exit or distressed holder base |

## 3. Output Discipline
- Cite exact `sourceId`, `sourceType`, and `occurredAtUtc` / `tradingDateEt` from `citations` for every relationship, quote, flow metric, and 13F holding.
- State clearly whether transmission benefits the peer (e.g., anchor capex expansion -> upstream equipment supplier) or squeezes the peer (e.g., anchor vertical integration or pricing pressure).
