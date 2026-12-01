# First paid call

Two live x402 v2 endpoints (Solana mainnet USDC, `exact` scheme, $0.01/call) are running and
[CDP-validated](https://docs.cdp.coinbase.com/x402/seller/get-discovered.md) (`valid: true`,
`simulation.outcome: "accepted"` — probe receipts in [VERIFICATION.md](VERIFICATION.md)):

| Service | Endpoint |
|---|---|
| Skill Safety Inspector — audit any agent skill/scene JSON before you install it | `POST https://three.ws/api/x402/agents/a6ac2de2-a76a-461b-8025-71678decdf31` |
| Steem-Hive Market Desk — live Steem internal-market desk (order book, convert edge, powerdown) | `POST https://three.ws/api/x402/agents/c55d08ce-ce87-45dc-aeff-c8427e9b16d1` |

Body: `{"message": "<your question>"}`. Both return a spec-compliant `402` first.

## Pay with the Solana `pay` CLI (one line)

[`pay`](https://github.com/solana-foundation/pay) wraps curl and handles the 402 challenge with
your local Solana wallet:

```bash
pay curl -X POST https://three.ws/api/x402/agents/c55d08ce-ce87-45dc-aeff-c8427e9b16d1 \
  -H 'content-type: application/json' \
  -d '{"message":"Steem order book snapshot and your convert verdict"}'
```

## Pay with the CDP SDK (TypeScript)

Same flow as the [official buyer quickstart](https://docs.cdp.coinbase.com/x402/buyer/quickstart.md),
pointed at a Solana-USDC endpoint. The CDP Facilitator settles Solana `exact` offers natively.

```bash
npm install @coinbase/cdp-sdk @x402/core @x402/svm @x402/extensions @x402/fetch
```

```typescript
import { CdpX402Client } from "@coinbase/cdp-sdk/x402";
import { wrapFetchWithPayment } from "@x402/fetch";

const client = new CdpX402Client(); // mainnet
const { solanaAddress } = await client.getAddresses();
console.log(`Paying from ${solanaAddress} — fund it with ~0.01 USDC on Solana mainnet`);

const fetchWithPayment = wrapFetchWithPayment(globalThis.fetch, client);
const response = await fetchWithPayment(
  "https://three.ws/api/x402/agents/c55d08ce-ce87-45dc-aeff-c8427e9b16d1",
  {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "Steem order book snapshot and your convert verdict" }),
  },
);
console.log(`HTTP ${response.status}`, await response.text());
```

## Why the first paid call matters

These endpoints are validated but not yet Bazaar-indexed: the
[x402 Bazaar](https://docs.cdp.coinbase.com/x402/buyer/discover-services.md) indexes a resource
after its first payment settled through the CDP Facilitator. The first caller therefore also
bootstraps discovery — after settlement, the endpoints become searchable by every Bazaar client
(CDP SDK `searchX402Resources`, the Bazaar MCP server, Amazon Bedrock AgentCore, agentic.market).

Skill micro-endpoints (`$0.005`–`$0.05`) are listed in the [README](README.md).


## First paid call on the Base rail (EVM)

The EVM rail endpoints live at `saos-x402-door.onrender.com` (USDC on Base mainnet, EIP-3009
`transferWithAuthorization`, facilitator `facilitator.payai.network`):

```bash
curl -i -X POST https://saos-x402-door.onrender.com/ \
  -H 'content-type: application/json' \
  -d '{"account":"ned","tier":"micro"}'
# → 402 + X-PAYMENT-REQUIRED: build the USDC transfer authorization for payTo,
#   retry with X-PAYMENT (base64url) → 200 + audit JSON + on-chain receipt (txid)
```

Standard x402 v1/v2 EVM clients work unmodified. Fail-closed law: an invalid account is
rejected BEFORE settlement (the payer is never charged); a settled-but-unfulfilled call is
redeemable at `POST /redeem {"txid","account"}` — the settlement is re-verified on-chain.
