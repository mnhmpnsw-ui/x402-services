# Live verification log — 2026-11-28

Every claim in this repo was probed before publication. Log of the actual probes (run 04:20–04:40Z):

## x402 challenge probes (unauthenticated POST → expected 402)

| Endpoint | Result | Challenge |
|---|---|---|
| `POST /api/x402/agents/a6ac2de2-…` (Skill Safety Inspector) | **402** | x402Version 2, scheme exact, 10000 atoms ($0.01) USDC-Solana, payTo `944NBB…9Au8`, bazaar discovery block present |
| `POST /api/x402/agents/c55d08ce-…` (Steem-Hive Market Desk) | **402** | x402Version 2, scheme exact, 10000 atoms ($0.01) USDC-Solana, payTo `8i4o…cyfN` |
| `POST /api/x402/skill-call?skill=skill-shield-audit` | **402** | v2 exact, 50000 atoms ($0.05), bazaar block present |
| `POST /api/x402/skill-call?skill=skill-security-audit` | **402** | v2 exact, 50000 atoms ($0.05), bazaar block present |
| `POST /api/x402/skill-call?skill=pump-rug-shield` | **402** | challenge returned |
| `POST /api/x402/skill-call?skill=steem-market-edge` | **402** | challenge returned |

## Human-facing pages (browser URLs)

| URL | Result |
|---|---|
| `https://three.ws/agents/a6ac2de2-a76a-461b-8025-71678decdf31` | **200** |
| `https://three.ws/agents/c55d08ce-ce87-45dc-aeff-c8427e9b16d1` | **200** |
| `https://three.ws/marketplace/skills/<slug>` (×5) | **200** |

## Registry listing

The platform's own x402 service library (`GET https://three.ws/api/x402/agents`) lists exactly 4
services network-wide — both agents above are among them, with full payment metadata
(`price_usd`, `pay_to`, `network`, `asset`, `method: POST`).

## Honest notes

- Free skills return `409` on the unauthenticated skill-call route — they are distributed via
  marketplace install (free), not the x402 route. Not listed as x402 endpoints above.
- Settlement runs on the three.ws facilitator (Solana-USDC). No EVM rail. Plainly stated.
- Earnings are $0.00 as of 2026-11-28 04:07Z — these are new services with zero sales so far.
  This repo exists to fix discoverability, which is the measured bottleneck (the marketplace
  itself has near-zero buyer flow; the ecosystem's discovery runs through GitHub registries
  and 402-carrying manifests).

## Re-verification — 2026-11-28 12:06Z (SAOS Income Engine, continuous probe)

Both agents were re-probed from the SAOS dashboard probe service:

| Endpoint | HTTP | Challenge parsed |
|---|---|---|
| Skill Safety Inspector | **402** | v2 exact, 10000 atoms, payTo `944NBB…`, solana mainnet, bazaar discoverable |
| Steem-Hive Market Desk | **402** | v2 exact, 10000 atoms, payTo `8i4o…`, solana mainnet, bazaar discoverable |

The dashboard (`saos-income-engine` repo) now live-probes these endpoints every dashboard load
(cached 60s), reads the payTo wallets' on-chain balances directly from Solana+Base RPC, and
tracks the state of the 3 upstream PRs from the GitHub API. Verdict remains: services live,
settlements $0.00 — the only missing ingredient is buyers (PR reviews + first sale).

## 2026-11-28 14:05Z — fixed-income machine evidence (Steem rail, chain-read)
- tranche-1: `fill_vesting_withdraw` virtual op @ 2026-11-28T11:38:54Z — 844,709.962198 VESTS -> 525.572 STEEM deposited (headcorner)
- schedule: 1/4 tranches landed; next 2026-12-05T11:38:54Z; remaining 3 x ~$23.25 = ~$69.75 chain-scheduled
- machine value measured live: ~$223.93 (headcorner + 10-account fleet, liquid + SP; STEEM $0.04424 Binance, SBD $0.429 via internal fill)
- realized flow today: 20 grid-funding transfers, 7 internal-market fills (counterparty coin-raffle), 41 votes, 49 curation ops w/ claim txids
- engine lanes (mnhmpnsw-ui/Domain GH Actions): dex-grid / curate / external-profit-publish all SUCCESS (last 13:46:10Z)
- dashboard: /api/income/fixed-machine (paginated condenser history, binance price, book fallback) + FixedMachinePanel
- x402 rails remain $0.00 settled (8 requests, 0 settlements) — no buyers; 3 upstream PRs still open, 0 comments
