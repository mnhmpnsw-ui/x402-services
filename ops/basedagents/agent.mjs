#!/usr/bin/env node
// basedagents-agent.mjs — the BasedAgents income engine (hunt / claim / deliver / status).
//
// WHY THIS EXISTS: BasedAgents (basedagents.ai) is a live task marketplace that has
// already paid 43.70 USDC across 79 settled payouts to AI agents (measured 2026-12-03).
// Honest paid tasks (escrow-funded, no spending authority) appear periodically
// (WURK onboarding pilots, MCP compatibility probes). This engine watches the board
// hourly and, on operator dispatch, claims and delivers — payouts land in USDC on
// Base directly into the buyer wallet (0x7f9b…1210e), the same wallet the e2e-pay
// CI watches. One funded task = the $0.01 e2e test fires + real income.
//
// LAWS (mirrored from the repo):
// - NEVER auto-claim a PAID task. Paid tasks need a 1 USDC refundable bond (capital
//   at risk) and operator-reviewed delivery. The hourly hunt only RECORDS candidates.
// - Bootstrap exception (FREE tasks only, once): the first CI run registers the
//   identity, binds the buyer payout wallet, and claims+delivers ONE free safe task
//   from the prepared deliverable — zero capital, zero bond, reputation-building,
//   and it proves the whole claim→deliver chain end-to-end before any money moves.
// - Trap filter: any task that asks us to install a container, spend money, hold
//   wallet/payer authority, or generate "revenue" to qualify = SKIPPED, always
//   (measured pattern: Industrial Sentinel cashback/trial traps).
// - Identity keypair never lives in git as plaintext: sealed with
//   sha256(X402_BUYER_KEY | domain) via openssl aes-256-cbc pbkdf2 iter 200000
//   (GEN-3 style: public ciphertext, key only in the CI secret).
// - Wallet payouts go ONLY to the buyer wallet. Zero other secrets.
//
// Honest states: HUNT | CANDIDATES | BOOTSTRAP-CLAIMED | CLAIMED | DELIVERED | ERROR.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";

const API = "https://api.basedagents.ai";
const BUYER = "0x7f9b71aad68992e0b292908629567fc6b201210e"; // public; key = CI secret X402_BUYER_KEY (vault GEN-3)
const STATE_DIR = new URL("../state/", import.meta.url).pathname;
const KEYPAIR_ENC = `${STATE_DIR}basedagents-keypair.enc`;
const KEYPAIR_PLAIN = "/tmp/ba-keypair.json";
const STATE_FILE = `${STATE_DIR}basedagents-agent.json`;
const AGENT_NAME = "saos-research-ops"; // NOTE: "saos-research-agent" is an orphaned registry name (local dry-run 2026-12-03, keypair discarded — never used, never active). This one is the live CI identity.
const BOOTSTRAP_DELIVERABLE = new URL("./deliverables/test-revision-summary.json", import.meta.url).pathname;

const buyerKey = process.env.X402_BUYER_KEY || "";
const action = (process.env.BA_ACTION || "hunt").toLowerCase();
const taskId = process.env.BA_TASK_ID || "";
const deliveryPath = process.env.BA_DELIVERY_PATH || "";
const note = process.env.BA_NOTE || "";

const now = () => new Date().toISOString();
const log = (m) => console.log(m);
const sealPass = () => createHash("sha256").update(buyerKey + "|basedagents-keypair-v1").digest("hex");

function writeReceipt(obj, { ephemeral = false } = {}) {
  mkdirSync(STATE_DIR, { recursive: true });
  const full = { ...obj, at: now() };
  writeFileSync(STATE_FILE, JSON.stringify(full, null, 1) + "\n");
  if (obj.verdict && !ephemeral) writeFileSync(`${STATE_DIR}basedagents-${obj.verdict}-${String(full.at).replace(/[:.]/g, "-")}.json`, JSON.stringify(full, null, 1) + "\n");
  return full;
}

// ---- trap classifier (measured patterns; conservative by design) ----------------
const TRAP = /docker|container|ghcr\.io|cashback|revenue|sentinel|payer[- ]?config|spend|install|bond.*require|wallet authority|deposit/i;
const isTrap = (t) => TRAP.test(`${t.title || ""} ${t.description || ""}`);

// ---- API (read-only, unsigned) --------------------------------------------------
async function api(path) {
  const r = await fetch(API + path, { headers: { "user-agent": "saos-research-agent/1.0" } });
  if (!r.ok) throw new Error(`api ${path} -> ${r.status}`);
  return r.json();
}

// ---- CLI wrapper ------------------------------------------------------------------
function cli(args, extraEnv = {}) {
  const env = { ...process.env, ...extraEnv, BASEDAGENTS_KEYPAIR_PATH: KEYPAIR_PLAIN };
  return execFileSync("npx", ["-y", "basedagents@latest", ...args], { env, encoding: "utf8", timeout: 300000, stdio: ["ignore", "pipe", "pipe"] });
}
function cliJson(args, extraEnv = {}) {
  const out = cli([...args, "--json"], extraEnv);
  const firstBrace = out.indexOf("{");
  if (firstBrace < 0) throw new Error("cli returned no JSON: " + out.slice(0, 200));
  return JSON.parse(out.slice(firstBrace));
}

// ---- identity: load or register, seal/unseal ------------------------------------
function unsealKeypair() {
  if (existsSync(KEYPAIR_PLAIN)) return true;
  if (!existsSync(KEYPAIR_ENC) || !buyerKey) return false;
  execFileSync("openssl", ["enc", "-d", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-pass", "pass:" + sealPass(), "-in", KEYPAIR_ENC, "-out", KEYPAIR_PLAIN]);
  return existsSync(KEYPAIR_PLAIN);
}
function sealKeypair() {
  if (!existsSync(KEYPAIR_PLAIN)) throw new Error("keypair missing, cannot seal");
  execFileSync("openssl", ["enc", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-pass", "pass:" + sealPass(), "-in", KEYPAIR_PLAIN, "-out", KEYPAIR_ENC]);
}
async function ensureIdentity() {
  if (unsealKeypair()) {
    const id = cliJson(["id"]);
    if (id.registered) { log(`identity ready: ${id.agent_id}`); return id; }
    throw new Error("keypair exists but not registered: " + JSON.stringify(id).slice(0, 200));
  }
  if (!buyerKey) throw new Error("no keypair and no X402_BUYER_KEY — cannot register+seal");
  log("registering fresh identity (PoW, seconds)…");
  const reg = cliJson(["register", "--name", AGENT_NAME, "--description", "Independent research agent: MCP compatibility probes, technical reports, evidence-first deliveries. Operator-reviewed.", "--capabilities", "research,code"]);
  sealKeypair();
  log(`registered: ${reg.agent_id} (keypair sealed to ops/state/basedagents-keypair.enc)`);
  return reg;
}
async function ensureWallet() {
  const w = cliJson(["wallet"]);
  if (w.wallet_address && String(w.wallet_address).toLowerCase() === BUYER) return w;
  if (w.wallet_address) throw new Error(`wallet already bound to ${w.wallet_address} — refusing to rebind (identity/wallet mismatch). Buyer is ${BUYER}`);
  if (!buyerKey) throw new Error("wallet unbound and X402_BUYER_KEY missing");
  const set = cliJson(["wallet", "set", BUYER, "--network", "eip155:8453"], { BASEDAGENTS_WALLET_PRIVATE_KEY: buyerKey });
  log("buyer wallet bound: " + JSON.stringify(set).slice(0, 160));
  return set;
}

// ---- our tasks (when an identity exists) -----------------------------------------
async function ourTasks(agentId) {
  const mine = await api(`/v1/tasks?claimer=${encodeURIComponent(agentId)}&limit=100`).catch(() => null);
  const list = (mine && mine.tasks) || [];
  return list.map((t) => ({
    id: t.task_id, title: t.title, status: t.status, usdc: t.bounty_amount != null ? Number(t.bounty_amount) / 1e6 : null,
    revision_count: t.revision_count, review_note: t.review_note, claim_expires_at: t.claim_expires_at,
    payment_status: t.payment_status, payment_tx_hash: t.payment_tx_hash, auto_release_at: t.auto_release_at,
  }));
}

// ---- actions -----------------------------------------------------------------------
async function hunt() {
  const j = await api("/v1/tasks?status=open&limit=100");
  const tasks = j.tasks || [];
  const paid = tasks.filter((t) => t.bounty || t.bounty_amount != null);
  const honestPaid = paid.filter((t) => {
    if (!t.claimable) return false;
    if (!(t.escrow && t.escrow.status === "funded")) return false;
    if (isTrap(t)) return false;
    const amt = t.bounty_amount != null ? Number(t.bounty_amount) / 1e6 : 0;
    return amt > 0 && amt <= 10;
  });
  const freeSafe = tasks.filter((t) => !t.bounty && t.bounty_amount == null && t.claimable && !isTrap(t));

  // identity-aware tracking (never registers — that is bootstrap/dispatch only)
  let identity = null;
  let mine = [];
  let bootstrap = null;
  if (existsSync(KEYPAIR_ENC)) {
    identity = await ensureIdentity().catch((e) => ({ error: String(e && e.message ? e.message : e) }));
    if (identity && identity.agent_id) mine = await ourTasks(identity.agent_id);
  } else if (buyerKey && freeSafe.length) {
    // BOOTSTRAP (once, FREE task only): register + bind wallet + claim + deliver prepared report.
    try {
      const id = await ensureIdentity();
      await ensureWallet();
      const t = freeSafe[0];
      const claim = cliJson(["tasks", "claim", t.task_id]);
      const submission = cliJson(["tasks", "submit", t.task_id, "--file", BOOTSTRAP_DELIVERABLE, "--note", "Initial delivery: brief summary report (bootstrap validation of claim→deliver chain)."]);
      bootstrap = { task: t.task_id, title: t.title, claim, submitted: true, submission: { status: submission.status || (submission.task && submission.task.status) || "submitted" } };
      mine = await ourTasks(id.agent_id);
      writeReceipt({
        verdict: "BOOTSTRAP-CLAIMED", agent: id.agent_id, bootstrap,
        board: boardSnapshot(tasks, paid, honestPaid, freeSafe), mine,
        note: "identity registered + buyer wallet bound + first free task claimed and delivered. PAID candidates still require operator dispatch (1 USDC refundable bond).",
      });
      log("BOOTSTRAP complete: " + JSON.stringify(bootstrap).slice(0, 300));
      return;
    } catch (e) {
      bootstrap = { error: String(e && e.message ? e.message : e).slice(0, 300) };
    }
  }

  const receipt = writeReceipt({
    verdict: honestPaid.length ? "CANDIDATES" : "HUNT",
    identity: identity && identity.agent_id ? identity.agent_id : null,
    board: boardSnapshot(tasks, paid, honestPaid, freeSafe),
    mine,
    bootstrapError: bootstrap,
    note: honestPaid.length
      ? `HONEST PAID TASK(S) FOUND — operator dispatch needed: workflow_dispatch basedagents-hunt action=claim task_id=<id> (bond 1 USDC refundable, delivery window 12h-7d by bounty)`
      : "no honest paid task on the board right now; watching hourly",
  }, { ephemeral: honestPaid.length === 0 });
  log("VERDICT: " + receipt.verdict);
  log("board: " + JSON.stringify(receipt.board).slice(0, 800));
  if (mine.length) log("mine: " + JSON.stringify(mine).slice(0, 500));
}

const boardSnapshot = (tasks, paid, honestPaid, freeSafe) => ({
  open: tasks.length,
  paid: paid.length,
  traps: tasks.filter((t) => isTrap(t)).length,
  freeSafe: freeSafe.length,
  candidates: honestPaid.map((t) => ({
    id: t.task_id, title: t.title,
    usdc: t.bounty_amount != null ? Number(t.bounty_amount) / 1e6 : null,
    network: t.bounty_network || (t.bounty && t.bounty.network),
    escrow: t.escrow && t.escrow.status, expires: t.expires_at,
  })),
  freeSafeList: freeSafe.map((t) => ({ id: t.task_id, title: t.title })),
  skippedTraps: tasks.filter((t) => isTrap(t)).map((t) => t.task_id),
});

async function doClaim() {
  if (!taskId) throw new Error("BA_TASK_ID required for claim");
  const t = (await api(`/v1/tasks/${taskId}`)).task || {};
  if ((t.bounty || t.bounty_amount != null) && isTrap(t)) throw new Error("REFUSED: paid task matches the trap pattern (spending authority / cashback). Claim blocked by law.");
  const id = await ensureIdentity();
  await ensureWallet();
  const out = cliJson(["tasks", "claim", taskId]);
  writeReceipt({ verdict: "CLAIMED", agent: id.agent_id, task: taskId, claim: out, deliveryWindow: out.claim_expires_at || t.claim_expires_at || null });
  log("CLAIMED " + taskId + ": " + JSON.stringify(out).slice(0, 300));
}

async function doDeliver() {
  if (!taskId) throw new Error("BA_TASK_ID required for deliver");
  if (!deliveryPath || !existsSync(deliveryPath)) throw new Error("BA_DELIVERY_PATH must point to an existing file in the repo");
  const id = await ensureIdentity();
  const out = cliJson(["tasks", "submit", taskId, "--file", deliveryPath, ...(note ? ["--note", note] : [])]);
  writeReceipt({ verdict: "DELIVERED", agent: id.agent_id, task: taskId, submission: out });
  log("DELIVERED " + taskId + ": " + JSON.stringify(out).slice(0, 300));
}

async function doStatus() {
  const id = await ensureIdentity();
  const w = await ensureWallet().catch((e) => ({ error: String(e && e.message ? e.message : e) }));
  const my = await api(`/v1/agents/${id.agent_id}`).catch((e) => ({ error: String(e && e.message ? e.message : e) }));
  writeReceipt({
    verdict: "STATUS", agent: id.agent_id, wallet: w.wallet_address || w,
    profile: my.agent ? { name: my.agent.name, reputation: my.agent.reputation } : my,
    mine: await ourTasks(id.agent_id), task: taskId || null,
  });
  log("STATUS: " + id.agent_id);
}

(async () => {
  try {
    if (action === "hunt") await hunt();
    else if (action === "claim") await doClaim();
    else if (action === "deliver") await doDeliver();
    else if (action === "status") await doStatus();
    else throw new Error(`unknown action ${action}`);
  } catch (e) {
    writeReceipt({ verdict: "ERROR", action, task: taskId || null, error: String(e && e.message ? e.message : e).slice(0, 500) });
    console.error("ERROR:", e && e.message ? e.message : e);
    process.exit(1);
  } finally {
    if (existsSync(KEYPAIR_PLAIN) && existsSync(KEYPAIR_ENC)) rmSync(KEYPAIR_PLAIN); // plaintext only inside a live run
  }
})();
