---
name: steem-market-edge
description: Live fair-value edge analysis for the Steem internal market (STEEM/SBD): order book spread, convert-rail edge from real fill receipts, powerdown timing — computed fresh from public RPC, never cached.
---

## Live automated service (optional, x402 — pay per call in USDC)

This package teaches your agent the full methodology for free. If you want the audit run as a
live managed service instead, the x402 endpoint is:

- Endpoint: `https://three.ws/api/x402/skill-call?skill=steem-market-edge` — POST with JSON body, x402 v2 exact scheme, USDC on Solana
- Price: $0.005/call
- Marketplace page: https://three.ws/marketplace/skills/steem-market-edge

The endpoint returns a spec-compliant 402 challenge first; standard x402 clients settle it automatically.

---

Live fair-value edge analysis for the Steem internal market (STEEM/SBD). Use when asked whether to buy or sell STEEM on the internal market, what the real spread is, or whether a pending SBD-to-STEEM conversion is worth it. This is the exact discipline a production trading desk runs on every beat — not a generic price checker.

## Why this is different from a price feed

The Steem internal market is a small book. The mid price lies: a large fill moves it. Two independent value lines exist and they disagree by design — the internal book (what traders pay) and the witness feed (what the chain's conversion mechanism redeems at). The edge between them is the only number that matters for action, and it must be computed fresh, never cached.

## Endpoints (public condenser RPC, e.g. https://api.steemit.com)

- `condenser_api.get_order_book [15]` — live bids and asks with `real_price` (SBD per STEEM).
- `condenser_api.get_feed_history []` — `current_median_history` = the chain's canonical SBD/STEEM conversion line.
- `market_history_api.get_trade_history [start, end, 25]` — recent real fills (6-hour window is enough).
- External USD anchor for both assets when available (any major ticker source) — the feed ratio is SBD/STEEM, not USD.

## Procedure

1. BOOK. Pull 15 levels each side. best_bid, best_ask, mid, spread_pct = (ask-bid)/ask. A spread above ~1% means the book is thin: any verdict must say so.
2. FAIR LINE. Compute fair_sbd_per_steem = steem_usd / sbd_usd from the external anchor. If the external anchor is unavailable, fall back to the witness feed ratio and LABEL the source honestly ("witness-feed" vs "usd").
3. EDGE. edge_pct = (fair - mid) / mid x 100. Positive = the internal market is CHEAP versus fair value (buying STEEM favors buyers); negative = expensive.
4. FILL REALITY CHECK. Compare your verdict against the last 25 real fills: if fills clustered far from mid, the executable price differs from the quoted one — say which side absorbed the impact.
5. CONVERSION VERDICT (if asked about convert). A pending SBD-to-STEEM conversion redeems at the feed rate over 3.5 days. Compare: redemption value (feed rate) vs immediate market sell (best bid). If the market bid beats redemption by more than the action threshold, converting is a loss versus selling. State CONVERT-HOLD when the edge does not clear the threshold. Never recommend restarting a conversion — a restart resets the payment clock by a week.
6. OUTPUT. Table: level, price, size for top 5 each side. Then: mid, spread, fair line + source, edge_pct, fill-reality note, one-sentence verdict (BUY / SELL / STAND-ASIDE with the reason).

## Hard rules

- Never quote a mid without the spread — a thin-book mid is a fabrication.
- Never mix the witness-feed ratio and the USD-derived line without labeling which one produced the edge.
- If the RPC node and a second node disagree on the book, report the disagreement; do not average.
- Realized conversion rates historically land below the naive feed-implied model; treat feed-redemption estimates as upper bounds and say so.
- Zero positions of your own: this skill only computes and judges; it never signs or broadcasts anything.
