// mainnet-preflight.mjs — REAL mainnet probe with what we have:
// buyer wallet (sealed key) signs a genuine EIP-3009 $0.01 authorization against the LIVE
// door's requirements, and we ask the REAL mainnet facilitator (PayAI) to VERIFY it.
// verify only — never settle (payer balance is 0; a settle would revert and burn the
// facilitator's gas). Honest receipt regardless of outcome. Zero secrets printed.
// Live result 2026-12-03T13:38Z: PayAI 200 {isValid:false, invalidReason:
//   "invalid_exact_evm_insufficient_balance"} — signature+format ACCEPTED on mainnet,
//   only balance missing. Receipt: ops/state/mainnet-preflight.json
import { Wallet } from 'ethers';
import fs from 'node:fs';
import crypto from 'node:crypto';

const BUYER_FILE = process.env.BUYER_FILE || '/tmp/vault-open/buyer.json';
const DOOR = 'https://saos-x402-door.onrender.com';
const FACILITATOR = 'https://facilitator.payai.network';
const BODY = { ecosystem: 'npm', name: 'left-pad', tier: 'lite' };

const buyer = JSON.parse(fs.readFileSync(BUYER_FILE, 'utf8'));
const w = new Wallet('0x' + buyer.privateKeyHex);
if (w.address.toLowerCase() !== String(buyer.address).toLowerCase()) throw new Error('buyer key/address mismatch');
console.log('payer :', w.address, '(key from vault seal — probe only)');

// 1) live 402 challenge from the production door (v1 header: envelope with accepts[])
const r0 = await fetch(DOOR + '/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(BODY) });
const v1b64 = r0.headers.get('x-payment-required');
if (r0.status !== 402 || !v1b64) { console.log('challenge FAILED:', r0.status); process.exit(1); }
const parsed = JSON.parse(Buffer.from(v1b64, 'base64url').toString('utf8'));
const req = parsed.accepts?.[0] || parsed;
if (!req?.payTo || !req?.asset || !req?.maxAmountRequired) { console.log('challenge shape unexpected:', JSON.stringify(parsed).slice(0, 300)); process.exit(1); }
console.log('[1] live 402 challenge: amount', req.maxAmountRequired, '| payTo', req.payTo, '| network', req.network, '| asset', req.asset, '| extra', JSON.stringify(req.extra));

// 2) genuine EIP-3009 signature (domain mirrors the door's extra.name/version + chainId 8453)
const t = Math.floor(Date.now() / 1000);
const auth = { from: w.address, to: req.payTo, value: String(req.maxAmountRequired), validAfter: String(t - 60), validBefore: String(t + 600), nonce: '0x' + crypto.randomBytes(32).toString('hex') };
const domain = { name: req.extra?.name || 'USD Coin', version: req.extra?.version || '2', chainId: 8453, verifyingContract: req.asset };
const types = { TransferWithAuthorization: [
  { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
  { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' }] };
const signature = await w.signTypedData(domain, types, auth);
const payment = { x402Version: 1, scheme: 'exact', network: req.network, payload: { signature, authorization: auth } };
console.log('[2] EIP-3009 signed | domain', `${domain.name}/${domain.version}/8453`, '| value', auth.value, 'units');

// 3) ask the REAL mainnet facilitator to verify (door's own v1 body shape)
let http = 0, vj = null;
try {
  const r = await fetch(FACILITATOR + '/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ paymentPayload: payment, paymentRequirements: req }) });
  http = r.status; vj = await r.json().catch(() => null);
} catch (e) { console.log('[3] facilitator unreachable:', e.message); }
console.log('[3] PayAI /verify ->', http, JSON.stringify(vj).slice(0, 400));

const reason = String(vj?.invalidReason ?? vj?.error ?? vj?.reason ?? '');
const verdict =
  vj?.isValid === true ? 'SIGNATURE-ACCEPTED (verify passed — only balance missing; settle would follow once funded)'
  : /balanc|insufficient|funds/i.test(reason) ? 'SIGNATURE-ACCEPTED-BALANCE-ONLY (facilitator rejected ONLY on payer balance — format+signature valid on mainnet)'
  : http === 0 ? 'FACILITATOR-UNREACHABLE'
  : 'REJECTED-OTHER (see reason — fix before funding)';
console.log('[4] verdict:', verdict);

// 4) honest receipt
const receipt = { at: new Date().toISOString(), kind: 'mainnet-preflight', payer: w.address, facilitator: FACILITATOR, facilitatorHttp: http,
  facilitatorBody: vj, verdict, signature: { scheme: 'EIP-3009 transferWithAuthorization', domain: { name: domain.name, version: domain.version, chainId: 8453, verifyingContract: req.asset }, value: auth.value, payTo: auth.to, payerBalanceUsdc: 0 },
  note: 'probe-only: verify without settle (0-balance payer; a settle would revert and waste facilitator gas). Once the buyer holds >=0.01 USDC the same signature+door path settles for real.' };
const dir = new URL('../state/', import.meta.url).pathname;
const stamp = receipt.at.replace(/[:.]/g, '-');
fs.writeFileSync(`${dir}mainnet-preflight-${stamp}.json`, JSON.stringify(receipt, null, 1) + '\n');
fs.writeFileSync(`${dir}mainnet-preflight.json`, JSON.stringify(receipt, null, 1) + '\n');
console.log('receipt ->', `${dir}mainnet-preflight-${stamp}.json`);
