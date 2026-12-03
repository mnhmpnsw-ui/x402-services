# unseal.sh — vault unseal on a fresh sandbox (GEN-3, PAT-era) — zero secret printing.
# Recovers the x402 e2e keys (mainnet buyer + testnet burner) from the git vault (mnhmpnsw-ui/vault-home).
# Requires the workspace PAT at /home/z/my-project/upload/*.secret (owner re-uploads it each round).
set -uo pipefail
umask 177
PAT_FILE="$(ls /home/z/my-project/upload/*.secret 2>/dev/null | head -1)"
[ -n "$PAT_FILE" ] || { echo 'FATAL: no PAT in ~/my-project/upload/ — ask the owner to re-upload'; exit 1; }
CRED="$(tr -d '[:space:]' < "$PAT_FILE")"
FP="$(printf '%s' "$CRED" | sha256sum | cut -d' ' -f1)"
echo "cred fp ${FP:0:8} (expect 796d88b8)"
printf 'Authorization: Bearer %s\n' "$CRED" > /tmp/ghhdr.u; chmod 600 /tmp/ghhdr.u

mkdir -p /tmp/vault-enc /tmp/vault-open; chmod 700 /tmp/vault-enc /tmp/vault-open
for f in "custody-intake/x402-buyer-wallet-20261202T190837Z.enc" \
         "custody-intake/$(curl -s -m 15 -H @/tmp/ghhdr.u 'https://api.github.com/repos/mnhmpnsw-ui/vault-home/contents/custody-intake' | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const j=JSON.parse(d);const h=(j||[]).find(x=>/^x402-testnet-burner-/.test(x.name));console.log(h?h.name:"NONE")})')" ; do
  case "$f" in *".enc") ;; *) continue ;; esac
  curl -sf -m 40 -H @/tmp/ghhdr.u -o "/tmp/vault-enc/$(basename "$f")" "https://raw.githubusercontent.com/mnhmpnsw-ui/vault-home/main/$f" \
    && echo "fetched: $(basename "$f")" || echo "fetch FAILED: $f"
done
rm -f /tmp/ghhdr.u

# unwrap P2 from the owner-PAT wrap
WP="$FP" openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "/tmp/vault-enc/${FP}.enc" -out /tmp/p2.u -pass env:WP 2>/dev/null || { echo 'unwrap FAILED'; exit 1; }
P2="$(cat /tmp/p2.u)"; rm -f /tmp/p2.u
P2FP="$(printf '%s' "$P2" | sha256sum | cut -c1-8)"
echo "P2 fp $P2FP (expect b886134b)"

for s in /tmp/vault-enc/x402-buyer-wallet-*.enc; do
  [ -f "$s" ] || continue
  PP="$P2" openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$s" -out /tmp/vault-open/buyer.json -pass env:PP 2>/dev/null && echo 'buyer wallet: OPEN -> /tmp/vault-open/buyer.json'
done
for s in /tmp/vault-enc/x402-testnet-burner-*.enc; do
  [ -f "$s" ] || continue
  PP="$P2" openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$s" -out /tmp/vault-open/testnet-burner.json -pass env:PP 2>/dev/null && echo 'testnet burner: OPEN -> /tmp/vault-open/testnet-burner.json'
done
chmod 600 /tmp/vault-open/*.json 2>/dev/null
node -e 'for (const f of ["buyer.json","testnet-burner.json"]){try{const j=JSON.parse(require("fs").readFileSync("/tmp/vault-open/"+f,"utf8"));console.log(f,"->",j.address)}catch(e){console.log(f,"missing")}}'
echo 'keys are 0600 in /tmp/vault-open — NEVER print them; remove when done.'
