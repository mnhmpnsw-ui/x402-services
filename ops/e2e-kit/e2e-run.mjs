// e2e-run.mjs (kit) — full x402 TESTNET E2E: 402 challenge -> EIP-3009 sign -> door -> x402.org verify+settle -> on-chain receipt.
// Payer: vault-sealed testnet burner. Door: ops/e2e-kit/door-testnet (Base Sepolia, Circle USDC mock 0x036CbD…).
// Receipt: ops/state/testnet-e2e/. Exit 0 only on on-chain-verified SUCCESS.
import { Wallet } from 'ethers';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const KIT = path.dirname(new URL(import.meta.url).pathname);          // …/ops/e2e-kit
const REPO = path.resolve(KIT, '../..');                              // repo root
const BURNER_FILE = process.env.BURNER_FILE || '/tmp/vault-open/testnet-burner.json';
const burner = JSON.parse(fs.readFileSync(BURNER_FILE, 'utf8'));
const w = new Wallet('0x' + burner.privateKeyHex);
const DOOR = process.env.DOOR_URL || 'http://localhost:3011';
const MOCK = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
const ANCHOR = '0x01Bd2879Cd9990Cb4B25cD6DE47f378Dc5D18B37';
const RPC = 'https://sepolia.base.org';
const BODY = { ecosystem: 'npm', name: 'left-pad', tier: 'lite' };
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

const rpc = async (method, params) => {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  return (await r.json()).result ?? null;
};
const usdcBal = async (a) => BigInt(await rpc('eth_call', [{ to: MOCK, data: '0x70a08231' + a.slice(2).padStart(64, '0') }, 'latest']));

console.log('== x402 TESTNET E2E ==');
console.log('payer  :', w.address);
const bal = await usdcBal(w.address);
console.log('balance:', bal.toString(), 'USDC-units (need 10000)');
if (bal < 10000n) { console.log('NOT FUNDED — claim from https://faucet.circle.com (Base Sepolia + USDC) first'); process.exit(1); }

// 1) unauthenticated POST -> 402 challenge
const r0 = await fetch(DOOR + '/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(BODY) });
const c = await r0.json();
console.log('\n[1] challenge:', r0.status, '| network:', c.accepts?.[0]?.network, '| asset:', c.accepts?.[0]?.asset, '| price:', c.accepts?.[0]?.maxAmountRequired, 'units');
if (r0.status !== 402) { console.log('expected 402 — abort'); process.exit(1); }

// 2) sign EIP-3009 (v1 payment, network 'base-sepolia' — live-proven against x402.org 2026-12-03)
const t = Math.floor(Date.now() / 1000);
const auth = { from: w.address, to: ANCHOR, value: '10000', validAfter: String(t - 60), validBefore: String(t + 600), nonce: '0x' + crypto.randomBytes(32).toString('hex') };
const signature = await w.signTypedData(
  { name: 'USDC', version: '2', chainId: 84532, verifyingContract: MOCK },
  { TransferWithAuthorization: [
    { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
    { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' }] },
  auth,
);
const payment = { x402Version: 1, scheme: 'exact', network: 'base-sepolia', payload: { signature, authorization: auth } };
const header = Buffer.from(JSON.stringify(payment)).toString('base64url');
console.log('[2] EIP-3009 signed (domain USDC/2/84532)');

// 3) pay
const r1 = await fetch(DOOR + '/scan', { method: 'POST', headers: { 'content-type': 'application/json', 'X-PAYMENT': header }, body: JSON.stringify(BODY) });
const j = await r1.json().catch(() => ({}));
console.log('[3] paid call:', r1.status, JSON.stringify(j).slice(0, 400));

const receipt = { at: new Date().toISOString(), payer: w.address, http: r1.status, door: DOOR, network: 'base-sepolia', usd: 0.01, product: 'package-safety-scan lite (npm:left-pad)', body: j };

// 4) on-chain verification (the only truth)
let verified = false;
const txid = j?.receipt?.txid;
if (/^0x[0-9a-fA-F]{64}$/.test(String(txid))) {
  let rc = null;
  for (let i = 0; i < 15 && !rc; i++) {
    await new Promise((r) => setTimeout(r, 4000));
    rc = await rpc('eth_getTransactionReceipt', [txid]);
    if (rc && rc.status === '0x1') break;
  }
  if (rc && rc.status === '0x1') {
    const pad = (a) => '0x' + '0'.repeat(24) + a.toLowerCase().replace(/^0x/, '');
    const log = (rc.logs || []).find((l) => String(l.address).toLowerCase() === MOCK.toLowerCase() && l.topics?.[0] === TRANSFER_TOPIC && String(l.topics[2] || '').toLowerCase() === pad(ANCHOR));
    verified = !!log && '0x' + log.topics[1].slice(-40).toLowerCase() === w.address.toLowerCase() && BigInt(log.data) === 10000n;
    receipt.txid = txid; receipt.block = parseInt(rc.blockNumber, 16); receipt.verifiedOnChain = verified;
    receipt.anchorUsdcAfter = (await usdcBal(ANCHOR)).toString();
    console.log('[4] ON-CHAIN:', verified ? `SUCCESS — Transfer(burner→ANCHOR, 10000) block ${parseInt(rc.blockNumber, 16)}` : 'tx confirmed but expected Transfer event not found');
    console.log('    explorer: https://sepolia.basescan.org/tx/' + txid);
  } else { receipt.verifiedOnChain = false; console.log('[4] tx not confirmed yet:', txid); }
} else { receipt.verifiedOnChain = false; console.log('[4] no txid in receipt'); }

const dir = path.join(REPO, 'ops/state/testnet-e2e');
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const f = path.join(dir, `${verified ? 'SUCCESS' : 'ATTEMPT'}-${stamp}.json`);
fs.writeFileSync(f, JSON.stringify(receipt, null, 1) + '\n');
console.log('\nreceipt ->', f);
console.log(verified ? 'VERDICT: SUCCESS — full x402 pipeline proven end-to-end on-chain' : 'VERDICT: not-verified (see receipt)');
process.exit(verified ? 0 : 1);
