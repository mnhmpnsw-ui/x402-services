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
- Settlement runs on the three.ws facilitator (Solana-USDC). The EVM/Base rail is LIVE since
  2026-12-01 (Render auto-deploy, E1-E5 live-verified): facilitator.payai.network, payTo
  0x01Bd…8B37 (ANCHOR), door + /scan both 402-challenge on mainnet. Listed on the402.dev
  (door + /scan, verdict=payable) and true402.dev (id 54a58743, manifest served from
  /.well-known/x402-service.json on the door itself).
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

## 2026-11-28T15:00Z — hands-powerup: 385.999 STEEM deployed liquid->SP (11 txids, owner order "buyer-independent actions")

Measured state before: army hands (lsa siq woq haran israelnews macrame tov wic wog cashmachine) held 40.05 STEEM liquid each
earning 0% since 2026-11-05 (army receipts: KEY-STASIS "honest sleep" — runners had no keys). Vault verify PASS on this machine
(P fp 9139b8f0 -> MAIN_KEY fp 8fc001a6 == headcorner:active law; crown-map opened fp 10dd4c4d; judge 14/14 ACTIVE-MATCH vs live
chain authorities, derivation self-tested 4/4 against KEYS-MAP documented pubs).

Execution: verify-then-sign per account (derived pubkey re-checked against LIVE active authority right before each signature),
STASIS gate checked, per-account buffers kept (hands 1.05 / cashmachine 10.05 / hcsoldier6 0.05), 3dp, broadcast_transaction_synchronous.

| account | swept STEEM | txid | block |
|---|---|---|---|
| lsa | 39.000 | 1388fc9bf8ec5a83e152 | 111721860 |
| siq | 39.000 | 42dd69a122054b9ba1f0 | 111721861 |
| woq | 39.000 | c21d3d09a917965b06a1 | 111721862 |
| haran | 39.000 | 58128859abd1ecefb94e | 111721863 |
| israelnews | 39.000 | b1d3ed6a3a532469d0c9 | 111721864 |
| macrame | 39.000 | 7b4ffe9d8fe170e78822 | 111721865 |
| tov | 39.000 | 35a58b691fa3469873cf | 111721866 |
| wic | 39.000 | bd518fcfb1d2cc07a9f9 | 111721867 |
| wog | 39.000 | 4efcd2b00901fd7a3ff0 | 111721868 |
| cashmachine | 29.999 | fdad6eaf6d765ab87639 | 111721869 |
| hcsoldier6 | 5.000 | 2a5268fce209df694b62 | 111721870 |

Read-back on chain after broadcast: vests +~1607 per 1 STEEM on every account, liquid exactly at keep level.
Honesty: this is capital deployment (liquidity -> SP), not realized profit. The realized yield = curation accrual the
external-profit book measures after this (next 24h beats). Bridge census (same hour): blocktrades.us TLS-refuses from BOTH
sandbox AND GitHub Actions runners; changeangel 525; ChangeNOW/SimpleSwap/StealthEX/Trocador: no STEEM pair — no signup-free
off-ramp exists for STEEM today (probe receipts: bridge/state/probe-2026-11-28T14-48-27Z.json).

## Roast-Check Re-Verification Round (owner trace 1a222b917f0167c5 · 2026-11-28 ~15:50Z)

Owner ordered a harsh self-audit ("don't trust your own claims, re-examine everything").
Every prior claim re-measured from zero, no self-trust. Findings:

| Claim | Re-verification (independent, fresh) | Verdict |
|---|---|---|
| tranche-1 landed 525.572 STEEM | deep pagination (202 ops) found fill_vesting_withdraw 11:38:54Z | TRUE |
| sp-sweep 51.164 STEEM→SP txid 73c9dba1… | get_block 111721278 shows exact transfer_to_vesting | TRUE |
| hands-powerup 385.999 STEEM→SP (11 txids) | get_block sampled 111721860/61/69: exact ops | TRUE |
| vault opens end-to-end from PAT | secretctl verify re-run live: P OPEN (fp 9139b8f0) → keys.env (5 vars) → owner-file → MAIN_KEY fp=8fc001a6 (law match) → chain-match PASS → 3 seals valid-JSON | TRUE (fresh) |
| 14/14 steem ACTIVE-MATCH | judge-3chains.mjs fresh run: 14/14 .active LIVE, 229 pairs, 8 hive_* properly skipped | TRUE (fresh) |
| "fleet's first curation votes ever" | WRONG — earlier manual w=8000 votes found today 01:03-02:00Z (pre-guard, by another lane); corrected to "first votes under the guarded deterministic plan" | CORRECTED |
| SBD savings interest as income path | sbd_interest_rate measured = 0 (dead chain-side) | DEAD (measured, not assumed) |

### Buyer-independent actions executed this round (chain-evidenced)

- **fleet curation, guarded plan**: 33 votes LIVE from 11 fleet accounts (w=1138, blocks 111722476-111722523,
  evidence `bridge/state/fleet-curate-2026-11-28T15-29-45Z.json`). Gates: verify-then-sign (posting authority
  bit-for-bit), VP-guard 75/95, RC-guard 20%, STASIS-checked, posting-only.
- **recurring lane added**: `Domain grids/fleet-curate.mjs` + `.github/workflows/fleet-curate.yml` (daily 07:41Z),
  secret FLEET_POSTING_WIFS (11 posting WIFs, sealed-box — same pattern as existing STEEM_POSTING_WIF).
  First lane beat ran 15:33Z from GitHub runners: 33 MORE guarded votes (w=1600), all success, receipts
  committed to `Domain grids/state/fleet-curate.jsonl`. **Total: 66 guarded fleet votes today, all with txids.**
- SP put to work by the fleet: 657.42 SP (~16.6% of headcorner's power) now earns curation daily, recurring.
- VP mechanics note (measured): consumption per 16% vote ≈ 0.3pp (the /50 law) — the VP-guard equilibrium
  assumption is conservative in the safe direction; VP stays ≥98% at current beat size.

## 2026-12-01 — EVM/Base rail LIVE: the Render door (first EVM rail of the fleet)

Live probe receipts (all measured 2026-12-01 11:18–11:45Z, UTC):

| Claim | Live evidence | TRUE? |
|---|---|---|
| x402.org public facilitator cannot settle Base mainnet | POST {paymentPayload(zero-sig), paymentRequirements(eip155:8453)} → HTTP 500 `"No facilitator registered for scheme: exact and network: eip155:8453"` | TRUE (measured) |
| facilitator.payai.network serves Base mainnet | same zero-sig probe → HTTP 200 signature-level rejection `"invalid_exact_evm_payload_authorization_valid_before"` + payer recovery — a real mainnet-capable verifier | TRUE (measured) |
| Render auto-deploys `main` of the public mirror | fix merged to `main` (ce6d085) at 11:27Z; `/health` payTo flipped 0x2767→0x01Bd by 11:29:45Z; `/scan` (new product) deployed in the same window | TRUE (measured — and it corrects the old "manual deploy only" belief) |
| E1 `/health` | 200 · payTo `0x01Bd…8B37` (ANCHOR) · health ok | PASS |
| E2 challenge | POST `{account:ned,tier:micro}` → 402 + `PAYMENT-REQUIRED` (v2) + `X-PAYMENT-REQUIRED` (v1) headers | PASS |
| E3 `/openapi.json` | 200 | PASS |
| E4 cashier-facilitator proof | zero-sig X-PAYMENT → 402 `"payment_invalid" · "reason":"invalid_exact_evm_payload_authorization_valid_before" · "via":"https://facilitator.payai.network/verify"` | PASS — the live cashier IS payai |
| E5 well-known | `/.well-known/l402-services` 200 · `/.well-known/402index-verify.txt` 200 | PASS |
| `/scan` product live | GET/POST → 402 (eip155:8453 · USDC-Base · payTo ANCHOR · $0.01 lite); bad input → 400 `"charged": false` (pre-settle rejection) | PASS |
| /scan garbage payment | zero-sig → 402 `"payment verify failed"` + `"charged": false` (fail-closed) | PASS |

Honest notes:
- The old door cashier (aud-2, x402.org facilitator) could never settle a real Base payment — live-probed
  again today before the fix: `No facilitator registered for scheme: exact and network: eip155:8453`.
- Deployed by Render auto-deploy from `main` of the public keyless mirror (no owner click was needed).
- Revenue: $0.00 on the new rail so far (measured, not assumed).
