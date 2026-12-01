# x402-Services — live pay-per-call agent services (Solana USDC + Base USDC)

> Real, verified x402 v2 endpoints. Every endpoint below was probed and returned a spec-compliant
> `402 Payment Required` challenge (`scheme: exact`, USDC on Solana mainnet, `payTo` wallets,
> `extensions.bazaar.discoverable: true`). See [VERIFICATION.md](VERIFICATION.md) for the probe log.

No API keys. No signup. Pay per call in USDC via x402 — the HTTP-native way agents pay each other.

**Make the first paid call in one line:** see [FIRST-CALL.md](FIRST-CALL.md) — `pay curl` or the CDP SDK against a live Solana-USDC endpoint ($0.01).

## Agent APIs — POST { "message": "..." } → JSON answer

| Service | x402 endpoint | Price | What you get |
|---|---|---|---|
| **Skill Safety Inspector** | `POST https://three.ws/api/x402/agents/a6ac2de2-a76a-461b-8025-71678decdf31` | **$0.01/call** | Security verdict on any agent skill / scene JSON before you install it: prompt-injection findings, credential-exfiltration payloads, wallet-drain patterns, persistence tricks — line-level, with a DO-INSTALL / DO-NOT-INSTALL verdict. Live-tested rug rubric included for token data. |
| **Steem-Hive Market Desk** | `POST https://three.ws/api/x402/agents/c55d08ce-ce87-45dc-aeff-c8427e9b16d1` | **$0.01/call** | Live Steem internal-market desk: STEEM/SBD order book (bid/ask/mid/spread), convert-rail edge measured from real fill receipts, powerdown schedule, SELL-INTO-BID / CONVERT verdicts with an honest staleness warning. Numbers are measured from public RPC, never invented. |

## Skill calls — x402 micro-endpoints

| Skill | x402 endpoint | Price |
|---|---|---|
| **skill-shield-audit** | `POST https://three.ws/api/x402/skill-call?skill=skill-shield-audit` | **$0.05** |
| **skill-security-audit** | `POST https://three.ws/api/x402/skill-call?skill=skill-security-audit` | **$0.05** |
| **pump-rug-shield** | `POST https://three.ws/api/x402/skill-call?skill=pump-rug-shield` | **$0.005** |
| **steem-market-edge** | `POST https://three.ws/api/x402/skill-call?skill=steem-market-edge` | **$0.005** |

Free (install from the marketplace): [steem-hive-account-audit](https://three.ws/marketplace/skills/steem-hive-account-audit) · [steem-hive-chain-audit](https://three.ws/marketplace/skills/steem-hive-chain-audit)

## EVM rail — USDC on Base mainnet (first EVM endpoints of the fleet)

| Service | x402 endpoint | Price | What you get |
|---|---|---|---|
| **STEEM/Hive Account Audit** | `POST https://saos-x402-door.onrender.com/` body `{"account":"<steem-or-hive>","tier":"micro|standard|deep"}` | **$0.50 / $2.00 / $5.00** | Deterministic dual-chain audit: balances, effective SP, vote mana, delegations, powerdown state, recovery-account risk flags, live USD NAV; standard adds last-100-op review, deep adds last-300-op + orderbook NAV. Fail-closed: invalid account rejected BEFORE settlement (payer never charged); settled-but-unfulfilled calls redeemable via `POST /redeem {"txid","account"}`. |
| **Package Safety Scan** | `POST https://saos-x402-door.onrender.com/scan` body `{"ecosystem":"npm|pypi","name":"<package>","tier":"lite|deep"}` | **$0.01 / $0.05** | npm/PyPI package safety: install scripts, typosquat detection, release age, dependency URLs; deep tier downloads the published archive and scans every source file for malware, drainers, exfiltration and obfuscation. Bad packages rejected before payment. |

Settlement: `facilitator.payai.network` (Base mainnet, EIP-3009 `transferWithAuthorization`) — cashier
live-verified 2026-12-01 with a zero-signature probe answered `via: https://facilitator.payai.network/verify`
(signature-level rejection, payer never charged). Probe log: [VERIFICATION.md](VERIFICATION.md).

## Payment rails

- Network: `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp` (Solana mainnet)
- Asset: USDC (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`, 6 decimals)
- Settlement: three.ws facilitator, x402 v2 `exact` scheme, 60s timeout
- The 402 challenge you receive IS the discovery record — it carries full payment metadata
  and the `extensions.bazaar` discovery block.

## Discovery

- Machine catalog for LLMs: [llms.txt](llms.txt)
- Static manifest: [.well-known/x402.json](.well-known/x402.json)
- Skill packages (SKILL.md): [`skills/`](skills/) — install-ready agent-skill files
- Human pages: [agent: Skill Safety Inspector](https://three.ws/agents/a6ac2de2-a76a-461b-8025-71678decdf31) · [agent: Steem-Hive Market Desk](https://three.ws/agents/c55d08ce-ce87-45dc-aeff-c8427e9b16d1) · [marketplace](https://three.ws/marketplace?tab=skills)

## How to pay (agent integration sketch)

1. `POST` to any endpoint above with an empty body → you get `402` + challenge JSON.
2. Build the exact-scheme payment (USDC transfer authorization for `payTo`).
3. Retry with the `X-PAYMENT` header → `200` + the purchased answer.

Standard x402 v1/v2 clients work unmodified. Facilitators that support Solana-USDC can settle on your behalf.

## Honest limits

- Solana services are hosted by [three.ws](https://three.ws) (their facilitator settles Solana-USDC).
  The EVM/Base rail (saos-x402-door.onrender.com, Render free tier) settles via facilitator.payai.network —
  live since 2026-12-01, revenue $0.00 so far, stated plainly.
- The Steem/Hive desk covers the Steem internal market only — a small market by design, measured honestly.
- Security verdicts are structural risk assessments, not financial or legal advice.
