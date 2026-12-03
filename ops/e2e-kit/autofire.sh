#!/usr/bin/env bash
# autofire.sh — fires the x402 $0.01 e2e THE MOMENT funding lands, either wallet:
#   mainnet buyer  0x7f9b71aad68992e0b292908629567fc6b201210e  (USDC on Base, needs 0.02)
#   testnet burner 0xDC643aCda53692DfEf9A123E15F757e90672Db6b (USDC on Base Sepolia, Circle faucet)
# Idempotent: mainnet re-uses ops/e2e-pay-test.mjs's own SUCCESS marker; testnet uses ops/state/testnet-e2e/DONE.
# Zero secrets printed; keys from /tmp/vault-open (unseal via unseal.sh); push via the workspace PAT.
set -uo pipefail
KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"   # …/ops/e2e-kit
REPO="$(cd "$KIT/../.." && pwd)"                       # repo root
cd "$REPO"

CRED="$(tr -d '[:space:]' < /home/z/my-project/upload/Titirotachgit.secret 2>/dev/null || true)"
AUTH=""
[ -n "$CRED" ] && AUTH="$(printf 'x-access-token:%s' "$CRED" | base64 -w0)"
gh() { [ -n "$AUTH" ] && git -c "http.https://github.com/.extraheader=AUTHORIZATION: Basic $AUTH" "$@"; }

BUYER=0x7f9b71aad68992e0b292908629567fc6b201210e
BURNER=0xDC643aCda53692DfEf9A123E15F757e90672Db6b
USDC_M=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913
USDC_T=0x036CbD53842c5426634e7929541eC2318f3dCF7e

bal() { # $1=rpc $2=token $3=addr -> USDC units (decimal)
  local H
  H=$(curl -s -m 12 -X POST "$1" -H 'content-type: application/json' \
      -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"eth_call\",\"params\":[{\"to\":\"$2\",\"data\":\"0x70a08231$(printf '%64s' "${3:2}" | tr ' ' 0)\"},\"latest\"]}" \
      | grep -o '"result":"0x[0-9a-fA-F]*"' | sed 's/.*"0x//;s/"$//')
  [ -n "$H" ] && echo $(( 16#$H )) || echo 0
}
commitpush() {
  git add ops/state/ 2>/dev/null || true
  if git diff --cached --quiet 2>/dev/null; then echo "(no receipt changes)"; return 0; fi
  git -c user.name=autofire -c user.email=z@saos.local commit -q -m "e2e autofire: $1 [skip ci]"
  [ -n "$AUTH" ] && gh push -q origin main 2>/dev/null && echo "receipt pushed" || echo "receipt committed locally (push failed/absent)"
}

[ -n "$AUTH" ] && gh pull -q origin main 2>/dev/null

M=$(bal https://base.publicnode.com $USDC_M $BUYER)
T=$(bal https://sepolia.base.org $USDC_T $BURNER)
echo "mainnet buyer : $M USDC units (fires at 10000)"
echo "testnet burner: $T USDC units (fires at 10000)"

# --- mainnet (the real $0.01) ---
if [ "$M" -ge 10000 ] 2>/dev/null; then
  V=$(node -e 'try{console.log(JSON.parse(require("fs").readFileSync("ops/state/e2e-pay.json","utf8")).verdict)}catch(e){console.log("none")}')
  echo "mainnet: funded; prior verdict: $V"
  if [ "$V" != "SUCCESS" ] && [ -f /tmp/vault-open/buyer.json ]; then
    KEY=$(node -e 'const j=JSON.parse(require("fs").readFileSync("/tmp/vault-open/buyer.json","utf8"));console.log("0x"+j.privateKeyHex)')
    X402_BUYER_KEY="$KEY" node ops/e2e-pay-test.mjs --selftest && X402_BUYER_KEY="$KEY" node ops/e2e-pay-test.mjs
    commitpush "mainnet e2e receipt"
  fi
fi

# --- testnet (free proof) ---
if [ "$T" -ge 10000 ] 2>/dev/null && [ -f /tmp/vault-open/testnet-burner.json ]; then
  if [ ! -f ops/state/testnet-e2e/DONE ]; then
    echo "testnet: funded -> launching local door + e2e"
    ( cd "$KIT/door-testnet" && PORT=3011 PUBLIC_HOST=localhost:3011 \
      X402_FACILITATOR=https://x402.org/facilitator X402_FACILITATORS=https://x402.org/facilitator \
      BASE_RPC=https://sepolia.base.org node server.js >/tmp/door-autofire.log 2>&1 & echo $! > /tmp/door-autofire.pid )
    sleep 2
    node "$KIT/e2e-run.mjs"; RC=$?
    kill "$(cat /tmp/door-autofire.pid 2>/dev/null)" 2>/dev/null
    if [ "$RC" = 0 ]; then mkdir -p ops/state/testnet-e2e && touch ops/state/testnet-e2e/DONE; fi
    commitpush "testnet e2e receipt"
  else
    echo "testnet: already done (DONE marker present)"
  fi
fi
echo "autofire round complete."
