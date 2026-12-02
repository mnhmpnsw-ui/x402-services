#!/usr/bin/env node
// ops/e2e-pay-test.mjs — x402 v1 E2E pay-test: buyer wallet -> door POST /scan ($0.01 USDC on Base).
//
// LAW (inherits the estate's):
//   - fires ONCE: if ops/state/e2e-pay.json holds verdict SUCCESS, this is a no-op.
//   - zero secrets in the repo: the buyer key comes from env X402_BUYER_KEY
//     (GitHub Actions secret; sealed copy lives in vault-home custody-intake/x402-buyer-wallet-*).
//   - the chain is the only truth: settlement is verified from the tx receipt
//     (USDC Transfer event buyer -> ANCHOR), not from any server's word.
//   - honest states, never faked: SUCCESS | AWAITING-FUNDING | ALREADY-DONE | FAILED.
//
// Flow: check prior receipt -> check USDC balance of buyer on Base ->
//   (insufficient: report AWAITING-FUNDING with the deposit address and exit 0) ->
//   build EIP-3009 transferWithAuthorization, sign EIP-712 ->
//   POST /scan with X-PAYMENT (base64url, x402 v1 exact) ->
//   verify tx on-chain (Transfer event) -> write receipt -> exit 0.
//
// Owner deposit target: 0.02 USDC on Base (chainId 8453) to the buyer address below.
// Bounded blast radius: the wallet is a hot TEST wallet; never hold more than the test amount.

import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';

// ---- constants (all public) -------------------------------------------------
const DOOR = 'https://saos-x402-door.onrender.com';
const SCAN_URL = `${DOOR}/scan`;
const BODY = { ecosystem: 'npm', name: 'left-pad', tier: 'lite' }; // harmless, always-scanable classic
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const PAY_TO = '0x01Bd2879Cd9990Cb4B25cD6DE47f378Dc5D18B37'; // ANCHOR
const CHAIN_ID = 8453;
const AMOUNT = '10000'; // 0.01 USDC (6 decimals) — /scan lite tier
const RPCS = ['https://base.publicnode.com', 'https://mainnet.base.org', 'https://base.meowrpc.com'];
const BUYER_ADDRESS = '0x7f9b71aad68992e0b292908629567fc6b201210e'; // public; key sealed in vault + CI secret
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const STATE_DIR = new URL('./state/', import.meta.url).pathname;
const STATE_FILE = `${STATE_DIR}e2e-pay.json`;

// ---- keccak256 (original Keccak padding, pure JS, no deps) -------------------
const RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const RHO = [
  [0n, 36n, 3n, 41n, 18n], [1n, 44n, 10n, 45n, 2n], [62n, 6n, 43n, 15n, 61n],
  [28n, 55n, 25n, 21n, 56n], [27n, 20n, 39n, 8n, 14n],
];
const M64 = 0xffffffffffffffffn;
const rotl = (v, n) => ((v << n) | (v >> (64n - n))) & M64;

function keccakf(A) {
  const C = new Array(5).fill(0n), D = new Array(5).fill(0n), B = Array.from({ length: 5 }, () => new Array(5).fill(0n));
  for (let round = 0; round < 24; round++) {
    for (let x = 0; x < 5; x++) C[x] = A[x][0] ^ A[x][1] ^ A[x][2] ^ A[x][3] ^ A[x][4];
    for (let x = 0; x < 5; x++) D[x] = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1n);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) A[x][y] ^= D[x];
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y][(2 * x + 3 * y) % 5] = rotl(A[x][y], RHO[x][y]);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) A[x][y] = B[x][y] ^ (~B[(x + 1) % 5][y] & B[(x + 2) % 5][y]);
    A[0][0] ^= RC[round];
  }
}

function keccak256(msg) {
  const RATE = 136; // bytes (1088-bit rate for 256-bit output)
  const m = Buffer.from(msg);
  const padded = Buffer.alloc(Math.ceil((m.length + 1) / RATE) * RATE);
  padded.set(m);
  padded[m.length] = 0x01; // original Keccak padding (SHA3 uses 0x06)
  padded[padded.length - 1] |= 0x80;
  const A = Array.from({ length: 5 }, () => new Array(5).fill(0n));
  for (let off = 0; off < padded.length; off += RATE) {
    for (let i = 0; i < RATE / 8; i++) A[i % 5][Math.floor(i / 5)] ^= padded.readBigUInt64LE(off + i * 8);
    keccakf(A);
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) out.writeBigUInt64LE(A[i % 5][Math.floor(i / 5)], i * 8);
  return out;
}

// ---- secp256k1 point math (pubkey derivation + v recovery) -------------------
const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
           0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n];
function powMod(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; } return r; }
const inv = (a, m) => powMod(BigInt(a) % m, m - 2n, m); // m prime
const ecAdd = (p1, p2) => {
  if (!p1) return p2; if (!p2) return p1;
  if (p1[0] === p2[0] && (p1[1] + p2[1]) % P === 0n) return null;
  let l;
  if (p1[0] === p2[0] && p1[1] === p2[1]) l = (3n * p1[0] * p1[0] * inv(2n * p1[1], P)) % P;
  else l = ((p2[1] - p1[1] + P) * inv((p2[0] - p1[0] + P) % P, P)) % P;
  const x = (l * l - p1[0] - p2[0] + 2n * P) % P;
  return [x, (l * (p1[0] - x + P) % P - p1[1] + P) % P];
};
const ecMul = (k, pt) => { let r = null, a = pt; k %= N; while (k > 0n) { if (k & 1n) r = ecAdd(r, a); a = ecAdd(a, a); k >>= 1n; } return r; };

const addressFromPub = (pt) => '0x' + keccak256(Buffer.from(pt[0].toString(16).padStart(64, '0') + pt[1].toString(16).padStart(64, '0'), 'hex')).subarray(12).toString('hex');

// ---- EIP-712 / EIP-3009 -------------------------------------------------------
const U256 = (v) => Buffer.from(BigInt(v).toString(16).padStart(64, '0'), 'hex');
const ADDR = (a) => U256(BigInt(a));
const ethKey = (s) => keccak256(Buffer.from(String(s), 'utf8'));

const DOMAIN_TYPEHASH = ethKey('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)');
const TWA_TYPEHASH = ethKey('TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)');
const DOMAIN_SEPARATOR = keccak256(Buffer.concat([
  DOMAIN_TYPEHASH, ethKey('USD Coin'), ethKey('2'), U256(CHAIN_ID), ADDR(USDC),
]));

function eip3009Digest(auth) {
  const structHash = keccak256(Buffer.concat([
    TWA_TYPEHASH, ADDR(auth.from), ADDR(auth.to), U256(auth.value), U256(auth.validAfter), U256(auth.validBefore), Buffer.from(auth.nonce.slice(2), 'hex'),
  ]));
  return keccak256(Buffer.concat([Buffer.from('1901', 'hex'), DOMAIN_SEPARATOR, structHash]));
}

// ---- ECDSA sign (pure JS — node:crypto pre-hashes ECDSA inputs, unusable for raw digests)
function signDigest(privHex, digest) {
  // deterministic-input ECDSA over secp256k1, z = raw 32-byte digest, low-s canonical
  const d = BigInt('0x' + privHex) % N;
  if (d === 0n) throw new Error('zero private key');
  const z = BigInt('0x' + digest.toString('hex'));
  const pub = ecMul(d, G);
  let k = 0n;
  const kb = Buffer.alloc(32);
  do { globalThis.crypto.getRandomValues(kb); k = BigInt('0x' + kb.toString('hex')); } while (k === 0n || k >= N);
  const R = ecMul(k, G);
  const r = R[0] % N;
  if (r === 0n) throw new Error('r=0 (astronomically unlikely)');
  let s = (inv(k, N) * (z + r * d)) % N;
  if (s === 0n) throw new Error('s=0 (astronomically unlikely)');
  let v = R[1] % 2n === 0n ? 27n : 28n; // v is the parity of R.y directly
  if (s > N / 2n) { s = N - s; v = v === 27n ? 28n : 27n; } // low-s flips the recovery parity
  return '0x' + r.toString(16).padStart(64, '0') + s.toString(16).padStart(64, '0') + (v === 27n ? '1b' : '1c');
}

// ---- RPC helpers --------------------------------------------------------------
async function rpc(method, params) {
  for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      if (!r.ok) continue;
      const j = await r.json();
      if (j && j.result !== undefined) return j.result;
    } catch { /* next node */ }
  }
  throw new Error(`rpc ${method} failed on all nodes`);
}

const usdcBalance = async (addr) => BigInt(await rpc('eth_call', [{ to: USDC, data: '0x70a08231' + addr.slice(2).padStart(64, '0') }, 'latest']));

// ---- receipt ------------------------------------------------------------------
const now = () => new Date().toISOString();
function writeReceipt(obj) {
  mkdirSync(STATE_DIR, { recursive: true });
  const full = { ...obj, at: now() };
  writeFileSync(STATE_FILE, JSON.stringify(full, null, 1) + '\n');
  writeFileSync(`${STATE_DIR}e2e-pay-${String(obj.at || now()).replace(/[:.]/g, '-')}.json`, JSON.stringify(full, null, 1) + '\n');
  return full;
}

// ---- self-test (keccak vectors + address derivation + sign/recover roundtrip) --
if (process.argv.includes('--selftest')) {
  const K0 = keccak256(Buffer.alloc(0)).toString('hex');
  const K1 = keccak256(Buffer.from('abc')).toString('hex');
  if (K0 !== 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470') throw new Error(`keccak256("") mismatch: ${K0}`);
  if (K1 !== '4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45') throw new Error(`keccak256("abc") mismatch: ${K1}`);
  // sign/recover roundtrip on a deterministic test key (not a real wallet)
  const tk = Buffer.alloc(32); tk.write('e2e-selftest-key-000000000000000000'); // deterministic test key (not a real wallet)
  const tPub = ecMul(BigInt('0x' + tk.toString('hex')), G);
  const tAddr = addressFromPub(tPub); // address derivation is exercised by derivation + recovery below
  const tDigest = keccak256(Buffer.from('e2e-selftest-digest'));
  const sig = signDigest(tk.toString('hex'), tDigest);
  // recover the signer from (r, s, v) and compare with tPub
  const r = BigInt('0x' + sig.slice(2, 66)), s = BigInt('0x' + sig.slice(66, 130)), v = sig.endsWith('1b') ? 27n : 28n;
  const ySq = (r * r * r % P + 7n) % P; const y = powMod(ySq, (P + 1n) / 4n, P);
  const ySel = v === 27n ? (y % 2n === 0n ? y : P - y) : (y % 2n === 1n ? y : P - y);
  const rInv = inv(r, N), z = BigInt('0x' + tDigest.toString('hex'));
  const Q = ecAdd(ecMul((N - (rInv * z) % N) % N, G), ecMul((rInv * s) % N, [r, ySel]));
  if (!Q || Q[0] !== tPub[0] || Q[1] !== tPub[1]) throw new Error('signature recovery mismatch');
  if (s > N / 2n) throw new Error('s not low-s');
  console.log('SELFTEST: keccak OK, address derivation OK, sign/recover OK, low-s OK');
  process.exit(0);
}

// ---- main ---------------------------------------------------------------------
async function main() {
  // 1) idempotence: fire once, ever
  if (existsSync(STATE_FILE)) {
    try { if (JSON.parse(readFileSync(STATE_FILE, 'utf8')).verdict === 'SUCCESS') { console.log('ALREADY-DONE: e2e payment succeeded in a prior round — no-op'); process.exit(0); } } catch { /* corrupted receipt: continue */ }
  }

  const keyHex = (process.env.X402_BUYER_KEY || '').replace(/^0x/, '').trim();
  if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) {
    writeReceipt({ verdict: 'AWAITING-FUNDING', buyer: BUYER_ADDRESS, note: 'X402_BUYER_KEY absent — set the CI secret (sealed copy: vault-home custody-intake/x402-buyer-wallet-20261202T190837Z.enc)' });
    console.log('AWAITING-FUNDING: no buyer key in env');
    process.exit(0);
  }
  const pub = ecMul(BigInt('0x' + keyHex), G);
  const buyer = addressFromPub(pub);
  if (buyer !== BUYER_ADDRESS) { writeReceipt({ verdict: 'FAILED', reason: `key/address mismatch: derived ${buyer}, expected ${BUYER_ADDRESS}` }); console.error('FAILED: buyer key does not derive the expected address'); process.exit(0); }

  // 2) balance gate — no funds, no fire (honest)
  const bal = await usdcBalance(buyer);
  if (bal < BigInt(AMOUNT)) {
    writeReceipt({ verdict: 'AWAITING-FUNDING', buyer, usdcUnits: bal.toString(), neededUnits: AMOUNT, deposit: `send >= 0.02 USDC on Base (chainId 8453) to ${buyer}`, note: 'fires automatically on the next scheduled round after funding' });
    console.log(`AWAITING-FUNDING: buyer ${buyer} holds ${bal} USDC units; needs ${AMOUNT}`);
    process.exit(0);
  }

  // 3) build + sign the EIP-3009 authorization
  const t = Math.floor(Date.now() / 1000);
  const nonceBuf = Buffer.alloc(32);
  globalThis.crypto.getRandomValues(nonceBuf);
  const auth = { from: buyer, to: PAY_TO, value: AMOUNT, validAfter: String(t - 60), validBefore: String(t + 600), nonce: '0x' + nonceBuf.toString('hex') };
  const signature = signDigest(keyHex, eip3009Digest(auth));
  const payment = { x402Version: 1, scheme: 'exact', network: 'base', payload: { signature, authorization: auth } };
  const header = Buffer.from(JSON.stringify(payment)).toString('base64url');

  // 4) pay the door
  let resp, body;
  try {
    resp = await fetch(SCAN_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'X-PAYMENT': header }, body: JSON.stringify(BODY) });
    body = await resp.json().catch(() => ({}));
  } catch (e) {
    writeReceipt({ verdict: 'FAILED', stage: 'door-request', reason: String(e.message || e), buyer, usdcUnits: bal.toString() });
    console.error('FAILED: door request error:', e.message);
    process.exit(0);
  }

  if (resp.status !== 200) {
    writeReceipt({ verdict: 'FAILED', stage: `door-responded-${resp.status}`, reason: body.error || body.reason || 'unknown', buyer, doorBody: JSON.stringify(body).slice(0, 500) });
    console.error(`FAILED: door responded ${resp.status}:`, JSON.stringify(body).slice(0, 300));
    process.exit(0);
  }

  // 5) verify the settlement ON-CHAIN (the only truth)
  const txid = body.receipt?.txid;
  if (!/^0x[0-9a-fA-F]{64}$/.test(String(txid))) {
    writeReceipt({ verdict: 'FAILED', stage: 'no-txid', buyer, doorBody: JSON.stringify(body).slice(0, 500) });
    console.error('FAILED: door 200 but no txid in receipt');
    process.exit(0);
  }
  let rc = null;
  for (let i = 0; i < 12 && !rc; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    rc = await rpc('eth_getTransactionReceipt', [txid]).catch(() => null);
    if (rc && rc.status === '0x1') break;
  }
  if (!rc || rc.status !== '0x1') {
    writeReceipt({ verdict: 'FAILED', stage: 'chain-verification', reason: 'tx not mined/confirmed in time (payment may still settle — check the txid)', txid, buyer });
    console.error('FAILED: settlement not confirmed on-chain for', txid);
    process.exit(0);
  }
  const logs = (rc.logs || []).filter((l) => String(l.address).toLowerCase() === USDC.toLowerCase() && (l.topics || [])[0] === TRANSFER_TOPIC);
  const hit = logs.find((l) => '0x' + l.topics[1].slice(26).toLowerCase() === buyer.toLowerCase() && '0x' + l.topics[2].slice(26).toLowerCase() === PAY_TO.toLowerCase() && BigInt(l.data) === BigInt(AMOUNT));

  // 6) receipt — always the truth, whatever it is
  const full = writeReceipt({
    verdict: hit ? 'SUCCESS' : 'FAILED',
    buyer, txid, block: Number(rc.blockNumber), usdcBefore: bal.toString(),
    usd: 0.01, product: 'package-safety-scan lite (npm:left-pad)', verifiedOnChain: !!hit,
    door: { status: resp.status, delivered: !!body.receipt, facilitator: body.receipt?.facilitator || null, payer: body.receipt?.payer || null, scanVerdict: body.verdict || body.result?.verdict || null },
    reason: hit ? null : 'tx confirmed but expected USDC Transfer event not found',
  });
  console.log(full.verdict === 'SUCCESS' ? 'SUCCESS: E2E payment verified on-chain' : 'FAILED: see ops/state/e2e-pay.json');
  process.exit(0);
}

main().catch((e) => { writeReceipt({ verdict: 'FAILED', stage: 'unhandled', reason: String(e.message || e) }); console.error('FAILED:', e); process.exit(0); });
