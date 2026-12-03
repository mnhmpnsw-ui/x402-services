# ops/e2e-kit — x402 E2E payment test kit ($0.01)

Everything needed to fire and prove the first x402 payment, on BOTH rails, with the
moment-of-funding autofire. Read `FUNDING.md` (repo root, Hebrew) for the two 30-second
funding paths for the owner.

## Components

| file | what |
|---|---|
| `door-testnet/` | Local TESTNET copy of the public door (Base Sepolia 84532, Circle USDC mock `0x036CbD…`, facilitator `https://x402.org/facilitator`). The live Render door stays mainnet-only — untouched. |
| `e2e-run.mjs`  | The test: 402 challenge → EIP-3009 signature → local door → facilitator verify+settle → on-chain Transfer verification → receipt in `ops/state/testnet-e2e/`. Exit 0 only on on-chain SUCCESS. |
| `autofire.sh`  | Watcher: checks BOTH wallet balances (mainnet buyer + testnet burner); whichever is funded fires its e2e; receipts committed `[skip ci]`. Idempotent. |
| `unseal.sh`    | Fresh-sandbox vault unseal (GEN-3): recovers the buyer + burner keys from `mnhmpnsw-ui/vault-home` using the workspace PAT. |

## Wallets (addresses public; keys sealed in the vault, never in this repo)

- **mainnet buyer** `0x7f9b71aad68992e0b292908629567fc6b201210e` — needs ≥ 0.02 USDC on Base → fires the REAL $0.01 payment to the live door (`ops/e2e-pay-test.mjs` from CI or autofire).
- **testnet burner** `0xDC643aCda53692DfEf9A123E15F757e90672Db6b` — needs ≥ 0.01 USDC on Base Sepolia (Circle faucet) → fires the free full-pipeline proof.

## Live-measured facts (2026-12-03)

- `https://x402.org/facilitator/verify` ACCEPTS our v1 payment shape (`{paymentPayload:{x402Version:1, scheme, network:'base-sepolia', payload:{signature, authorization}}, paymentRequirements}`) — a real EIP-3009 signature from the burner was rejected ONLY with `invalid_exact_evm_insufficient_balance` (i.e. signature+format+domain all valid; balance the only missing piece).
- Mock USDC domain on 84532: name `USDC`, version `2` — on-chain `DOMAIN_SEPARATOR()` = `0x71f17a3b2ff373b803d70a5a07c046c1a2bc8e89c09ef722fcb047abe94c9818` (matched locally).
- The faucet landscape (measured + cross-checked vs the ecosystem): Circle faucet is the ONLY testnet-USDC source; it requires a human reCAPTCHA. All open faucet APIs are dead (NXDOMAIN/404/login).
- EIP-3009 = the buyer never needs ETH for gas; the facilitator submits and pays gas.

## Run (sandbox with the PAT in ~/my-project/upload/)

```bash
bash ops/e2e-kit/unseal.sh          # once per sandbox: recover keys 0600 → /tmp/vault-open/
bash ops/e2e-kit/autofire.sh        # watch + fire (also what the cron watcher runs)
# or, once the burner is funded:
node ops/e2e-kit/e2e-run.mjs        # (door started automatically by autofire; manually:
#   cd ops/e2e-kit/door-testnet && PORT=3011 PUBLIC_HOST=localhost:3011 \
#   X402_FACILITATOR=https://x402.org/facilitator X402_FACILITATORS=https://x402.org/facilitator \
#   BASE_RPC=https://sepolia.base.org node server.js & )
```

CI note: `e2e-pay.yml` runs hourly with the `X402_BUYER_KEY` secret — the mainnet rail fires on
its own within an hour of funding even without this kit.
