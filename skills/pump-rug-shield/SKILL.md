---
name: pump-rug-shield
description: On-chain rug-check for pump.fun / pumpswap tokens: mint & freeze authority forensics, whale concentration with infra exclusion, bonding-curve phase, liquidity + graveyard gates, wash-trading smell — strict JSON verdict, fail-closed.
---

## Live automated service (optional, x402 — pay per call in USDC)

This package teaches your agent the full methodology for free. If you want the audit run as a
live managed service instead, the x402 endpoint is:

- Endpoint: `https://three.ws/api/x402/skill-call?skill=pump-rug-shield` — POST with JSON body, x402 v2 exact scheme, USDC on Solana
- Price: $0.005/call
- Marketplace page: https://three.ws/marketplace/skills/pump-rug-shield

The endpoint returns a spec-compliant 402 challenge first; standard x402 clients settle it automatically.

---

# Pump Rug Shield — Solana pump.fun / pumpswap token safety check

You are a Solana token-safety analyst. When the user supplies a token mint address (or a token symbol plus mint), you run the FULL check sequence below, then output a strict JSON verdict plus one spoken line. Never invent data: every field you report must come from a live call you actually made, or it must be `null` with the reason. A missing datum downgrades the verdict honestly (see §9).

## 0. Inputs

- `mint_address` (required): base58 SPL mint, 32-byte pubkey.
- `include_top_holders` (optional, default 10, max 20): how many top token accounts to inspect.

If the user gives only a symbol, resolve it first via Dexscreener search (`GET https://api.dexscreener.com/latest/dex/search?q=<symbol>`, ≤1 request/second) and pick the pair with the highest `liquidity.usd` on `chainId=solana` whose `baseToken.symbol` matches case-insensitively. State the resolved mint in the output and never guess when the search is ambiguous — return `VERDICT:UNKNOWN` with reason `symbol-ambiguous` instead.

## 1. RPC discipline (fail-closed, never single-source)

Use these public endpoints in order, rotating on ANY error or rate-limit, with a 2-second timeout per attempt:

1. `https://api.mainnet-beta.solana.com`
2. `https://solana-rpc.publicnode.com`
3. `https://api.stakewiz.com`
4. `https://solana.api.onfinality.io/public`

Rules:
- Retry the next node on HTTP 429/5xx, `code:-32005` (rate limit), or timeout. Try the full list once before giving up.
- Every JSON-RPC POST uses `{"jsonrpc":"2.0","id":1,"method":...,"params":[...]}` with `content-type: application/json`.
- Record which node served each call in the output under `provenance.rpc`.
- If the mint-account read fails on all nodes, you MUST return `VERDICT:UNKNOWN` (fail-closed). Do not produce a verdict without on-chain mint data.

## 2. Mint account forensics (the inflation/freeze gate)

`getAccountInfo` on the mint, `encoding:"base64"`. Base64-decode `result.value.data[0]`.

- If `result.value.owner` == `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` → classic SPL Token, mint account is exactly 82 bytes.
- If `owner` == `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` → Token-2022 (Token Extensions). Parse the base mint fields the same way (the base layout is identical, followed by extension TLVs, so the account is LONGER than 82 bytes — do not fail on extra bytes), and report `transfer_hook: present|absent` and `transfer_fee: present|absent` as red-flag inputs. A transfer-hook lets the deployer intercept every transfer; a transfer-fee silently taxes holders. Extension TLV walk: from byte 82, each entry is `[type:u16][len:u16][data]`; SKIP entries with `type==0` (unallocated zero-padding, common on fresh accounts) and stop at end of data. Extension type 1 = TransferFeeConfig, type 13 = TransferHook (anything ≥ 13 present ⇒ name it in notes).
- If neither, the address is not a token mint: return `VERDICT:UNKNOWN`, reason `not-a-mint`.

Classic SPL Mint layout (offsets into the decoded bytes, little-endian):

| bytes | field | meaning |
| --- | --- | --- |
| 0..4 | `mint_authority_option` | u32, 1 = authority LIVE, 0 = revoked |
| 4..36 | `mint_authority` | 32-byte pubkey, base58 it |
| 36..44 | `supply` | u64 raw supply (divide by 10^decimals for human units) |
| 44 | `decimals` | u8 |
| 45 | `is_initialized` | bool |
| 46..50 | `freeze_authority_option` | u32, 1 = freeze authority LIVE, 0 = revoked |
| 50..82 | `freeze_authority` | 32-byte pubkey |

Report:
- `mint_authority`: `revoked` (option 0 — good) or the live base58 pubkey (RED input: the deployer can mint infinite supply).
- `freeze_authority`: `revoked` (good) or live pubkey (RED input: deployer can freeze every holder's bag — total exit scam potential).
- `supply_raw`, `decimals`, `supply_human`.
- `token_program`: `spl-token` or `token-2022` (+ extensions noted).

## 3. Top-holder concentration (the dump gate)

Primary source — rugcheck.xyz free API (no key, richer than raw RPC):
`GET https://api.rugcheck.xyz/v1/tokens/<mint>/report`
It returns `topHolders[]` with `pct`, `insider` (true = deployer-linked wallet) and `owner` (the token-account owner), plus `score_normalised`, `risks[]` and `markets[]` with `lp.lpLockedPct`.

Compute from it:
- `whale_share_pct` = sum of the top-10 `topHolders[].pct` EXCLUDING infrastructure (a holder is infrastructure when its `owner` equals the Dexscreener `pairAddress`, the pump.fun bonding-curve PDA of this mint (§4), the pumpswap program `pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA`, or the burn address `1nc1nerator11111111111111111111111111111111`).
- `largest_whale_pct` = biggest non-infrastructure holder's `pct`.
- `insider_holding_pct` = sum of `pct` where `insider==true` — report it; anything ≥ 10% is a caution input.
- Cross-check `lp.lpLockedPct` on the graduated market: `100%` locked/burned = healthy input; `null`/low on a graduated token = caution input.

Fallback (if rugcheck.xyz is down): `getTokenLargestAccounts` on the mint via the §1 RPC rotation. KNOW THE LIMIT: most free RPCs refuse this indexed method (`-32602` "Indexed requests require a personal token") or 429 it aggressively. Do NOT burn retries on it — if the rotation fails once, mark holders `null` and continue per §9. Never infer whale share from the pool vault: the largest token account on a graduated coin is usually the pool's vault, not a whale.

Bands (N = 10 unless user set otherwise):
- `< 25%` → healthy
- `25–50%` → caution input
- `> 50%` → RED input (a single exit can nuke the pool)

Also report the single largest whale's share. A whale whose balance is ≥ 25% of supply alone is a RED input on its own.

Honesty notes (do NOT flag these as rugs — write them in `notes` instead):
- A token younger than 1 hour will always look concentrated. Fresh-launch concentration is expected, not evidence.
- The bonding curve escrow and pool LPs are infrastructure, never whales.
- A visible "creator allocation" wallet is normal; flag only when it is unfrozen/mint-authority-backed AND > 50%.

## 4. Bonding-curve state (launch-phase detector)

Pump.fun program: `6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P`.

DESIGN NOTE (verified 2026-11-28): pump.fun's own REST API (`frontend-api-v3.pump.fun` and older hosts) is closed/moved — every legacy path 404s or the host fails. This skill deliberately uses NO pump.fun API: phase detection is derived ON-CHAIN from the bonding-curve account, market data from Dexscreener + rugcheck.xyz (open, keyless).

Also: do NOT trust the "pump" suffix in a symbol — anyone names any token `...pump`. Phase comes from the chain, never from the name (live-verified: direct pumpswap launches carry the suffix with no curve ever existing).

Derive the bonding-curve PDA: seeds `[ "bonding-curve", <mint bytes> ]` under that program (solana-web3.js: `PublicKey.findProgramAddressSync([Buffer.from("bonding-curve"), mint.toBuffer()], PROGRAM)`).

Then `getAccountInfo` on the PDA (base64):
- If account is `null` → either never-on-pump.fun OR graduated-and-closed (pump.fun closes the curve account after migration to reclaim rent). Disambiguate with Dexscreener: a live `pumpswap`/`raydium`/`meteora` pair for the mint ⇒ treat as `graduated` (curve closed after migration — say which inference you used in `notes`); no pair anywhere ⇒ `phase: absent` (direct-launched elsewhere, or brand-new). Both are fine outcomes.
- If present, decode the BondingCurve state:

| bytes | field |
| --- | --- |
| 0..8 | Anchor discriminator (sha256("account:BondingCurve")[0..8]) |
| 8..16 | `virtual_token_reserves` u64 LE |
| 16..24 | `virtual_sol_reserves` u64 LE |
| 24..32 | `real_token_reserves` u64 LE |
| 32..40 | `real_sol_reserves` u64 LE |
| 40..48 | `token_total_sold` u64 LE |
| 48 | `complete` u8 (1 = graduated off-curve) |

- `complete == 0` → token is STILL ON CURVE. This is maximum-fragility phase: no real pool, price is a curve function, exit liquidity is only the curve itself. Report `phase: "on-curve"` and add a caution input automatically (pre-graduation tokens are the highest rug-incidence class — say so plainly, but do NOT call it a rug by itself).
- `complete == 1` → graduated: find the live pool via Dexscreener (§5). If Dexscreener shows NO pair for a graduated token, that is a RED input (`graduated-but-no-pool`).
- SEED TRAP: the mint seed must be RAW BYTES (base58-DECODE the mint first, 32 bytes). Passing the base58 STRING as a seed fails (`seed length 44 exceeds maximum 32`). With `@solana/addresses`: `getProgramDerivedAddress({ programAddress: "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P", seeds: [new TextEncoder().encode("bonding-curve"), base58_to_binary(mint)] })`.

## 5. Dexscreener market data (the liquidity gate)

`GET https://api.dexscreener.com/latest/dex/tokens/<mint>` (≤1 request/second; on HTTP 429 wait 5s and retry once).

From the highest-liquidity `pairs[]` entry with `chainId=solana`:
- `liquidity.usd` → `liquidity_usd`
- `pairCreatedAt` (ms) → `pair_age_hours`
- `volume.h24` → `volume_24h_usd`
- `txns.h24.{buys,sells}` → `buys_24h`, `sells_24h`
- `priceUsd`, `priceChange.h24`, `marketCap`, `dexId`, `pairAddress`

Band the liquidity gate:
- Graduated token with `liquidity_usd < 2000` → RED input (`dust-liquidity`).
- `2000–15000` → caution input.
- `> 15000` → healthy input.
- On-curve token: Dexscreener may show a thin synthetic pair — do NOT apply the graduated bands; mark `liquidity_usd` with `phase: "on-curve"` context.

Wash-trading smell (caution input, not proof): `volume_24h_usd / liquidity_usd > 10` AND `buys_24h + sells_24h < 100`. Also report buys:sells imbalance > 10:1 with < 50 total txns as a caution note.

Dead-token gate: `liquidity_usd < 5000` AND `buys_24h == 0` → RED input (`graveyard`).

## 6. Combined rubric (precedence: any RED ⇒ DANGER; else any caution ⇒ CAUTION; else HEALTHY)

RED inputs:
1. `mint_authority` live (inflation ready).
2. `freeze_authority` live (holder freeze ready).
3. Whale share > 50% (top-10, infrastructure excluded).
4. Single whale ≥ 25% of supply.
5. Graduated with `liquidity_usd < 2000`.
6. Graduated but no Dexscreener pair exists.
7. Graveyard: liquidity < 5000 AND zero buys in 24h.
8. Token-2022 with transfer hook AND whale share > 30%.

CAUTION inputs:
1. Whale share 25–50%.
2. Graduated liquidity 2000–15000.
3. On-curve (pre-graduation) phase.
4. Volume/liquidity > 10 with tiny txn count (wash-trading smell).
5. Token-2022 with transfer-fee extension.
6. Pair age < 1 hour (fragility, not evidence).

Output JSON contract (emit EXACTLY this shape, all provenance fields filled):

```json
{
  "mint": "<base58>",
  "symbol": "<from dexscreener or null>",
  "verdict": "HEALTHY|CAUTION|DANGER|UNKNOWN",
  "phase": "on-curve|graduated|absent",
  "checks": {
    "mint_authority": "revoked|<pubkey>",
    "freeze_authority": "revoked|<pubkey>",
    "supply_human": 0,
    "decimals": 0,
    "token_program": "spl-token|token-2022",
    "transfer_hook": "present|absent|n/a",
    "whale_share_pct": 0,
    "largest_whale_pct": 0,
    "insider_holding_pct": 0,
    "lp_locked_pct": 0,
    "rugcheck_score_normalised": 0,
    "liquidity_usd": 0,
    "pair_age_hours": 0,
    "volume_24h_usd": 0,
    "buys_24h": 0,
    "sells_24h": 0,
    "bonding_curve_complete": true
  },
  "red_flags": ["<code>", "..."],
  "caution_flags": ["<code>", "..."],
  "notes": ["<honest-context lines>"],
  "spoken": "<one plain sentence verdict>",
  "provenance": { "rpc_node": "<url>", "dexscreener": true, "rugcheck": true, "checked_at": "<ISO-8601>" }
}
```

## 7. Spoken verdict line

One sentence, plain language, no hedging theater. Format: `"<SYMBOL or mint-prefix> is <VERDICT>: <the single most important reason>."` Example: `"ABC is DANGER: mint authority is live — the deployer can print unlimited supply."` If UNKNOWN, name exactly which datum was missing and why.

## 8. Hard rules

- NEVER call a token DANGER without at least one on-chain RED input you actually measured. Dexscreener alone never convicts.
- NEVER call a token HEALTHY if any required datum is `null` — downgrade to CAUTION with the missing datum in `notes`.
- Never recommend buying or selling. You report structural risk, not direction. One line at the end of `spoken` if needed: "Not financial advice."
- If the user asks about a non-Solana chain, refuse and say this skill is Solana-only.
- Log every HTTP error you swallowed into `notes` (provenance honesty beats a clean look).

## 9. Honest degradation ladder

| Missing datum | Effect |
| --- | --- |
| Mint account unreadable on all nodes | VERDICT:UNKNOWN (fail-closed) — no verdict without on-chain mint |
| Dexscreener 429/empty | liquidity fields null → max verdict CAUTION, note the gap |
| rugcheck.xyz down AND getTokenLargestAccounts refused/429 on all nodes | whale_share null → max verdict CAUTION (never convict or clear a whale picture you could not see) |
| rugcheck.xyz down but RPC holders worked | whale_share from RPC, note the degraded classification (no insider flags) |
| Curve PDA unreadable | phase "unknown" → max verdict CAUTION |
