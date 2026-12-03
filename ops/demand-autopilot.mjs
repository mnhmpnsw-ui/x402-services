// ops/demand-autopilot.mjs — סבב ביקוש-הכנסה: מודד הכל מ-API-ים ציבוריים, כותב קבלה ל-git.
// רץ בשתי סביבות: GitHub Actions (schedule) וכל Node מקומי. אפס תלות. אפס מפתחות.
// חוק: השרשרת היא האמת היחידה — אין מספר בקבלה שלא נמדד בסבב הזה עצמו.
//
// פסוק-דין:
//   GREEN — כל האספקה שלנו חיה, הרישומים הקריטיים קיימים, מד ההכנסה נקרא מהשרשרת.
//   RED×N — N כשלים של רכיבים שלנו (כל כשל מבודד; כשל אחד לא מפיל את השאר).
//   אתרי-צד-שלישי (lumiere) — פסק-דין הוגן: הפסקה שלהם = אזהרה (warnings) בקבלה,
//   לא RED. ה-RED שלנו מודד רק את מה שאנחנו מספקים; מוניטור חיצוני שנפל לא אומר
//   כלום על האספקה שלנו (נמדד 2026-12-03: REDx3 דומם מ-hang חולף של lumiere — אפס
//   קשר לדלת/לסוכנים/להכנסה). ניסיון-כפול לפני אזהרה.
// הכנסה $0 אינה כשל — זו תוצאת שוק. הלופ מבטיח שכל קונה פוטנציאלי יכול לשלם ולקבל.

const DOOR = "https://saos-x402-door.onrender.com";
const ANCHOR = "0x01Bd2879Cd9990Cb4B25cD6DE47f378Dc5D18B37".toLowerCase();
const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913".toLowerCase();
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const SOL_V1 = "944NBBi1ULyatuztscno8RXFTJPc2EsTB2p9gLA9Au8";
const SOL_V2 = "8i4o24yKQQZ5FvJr1kKoXy351vqns9dGWwziZqfHcyfN";
const USDC_SOL_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const OUR_AGENTS = ["a6ac2de2-a76a-461b-8025-71678decdf31", "c55d08ce-ce87-45dc-aeff-c8427e9b16d1"];
const TRUE402 = "https://true402.dev/api/v1/services/a2981587-62e9-4925-8fd2-954c52ecf799";
// 02.12 ביקורת: ה-head נקרא מצומת אחד וה-getLogs נשלח לצומת אחר — פערי סנכרון
// בין-צמתיים גרמו ל-"beyond head" פנטומי (בלוק ~65,167,XXX נחתך ל"65167").
// עכשיו: 4 צמתים, הסריקה כולה מצומת יחיד, ניסיון חוזר עם חידוש-head וקיצוץ,
// הודעות שגיאה מלאות (160 תווים — לא 60).
const BASE_RPCS = ["https://mainnet.base.org", "https://base.publicnode.com", "https://base.drpc.org", "https://base.meowrpc.com"];

const failures = [];
const warnings = [];
const fail = (m) => { failures.push(m); console.log("  X " + m); };
const warn = (m) => { warnings.push(m); console.log("  ! " + m); };
const ok = (m) => console.log("  V " + m);

const j = async (url, ms = 15000, init) => {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: c.signal, cache: "no-store" });
    const txt = await r.text();
    let body = null; try { body = JSON.parse(txt); } catch {}
    return { s: r.status, j: body, txt };
  } finally { clearTimeout(t); }
};
const post = (url, body, ms) => j(url, ms, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// ניסיון-כפול למוניטור-חיצוני — אתר שנופל לרגע לא יצעק RED על האספקה שלנו (נמדד 03.12).
const jRetry = async (url, ms = 15000, tries = 2) => {
  let last = null;
  for (let t = 0; t < tries; t++) {
    try { return await j(url, ms); }
    catch (e) { last = e; if (t < tries - 1) await new Promise(res => setTimeout(res, 900 * (t + 1))); }
  }
  throw last;
};

const hexToNum = (v) => (typeof v === "string" ? parseInt(v, 16) : Number(v));

async function rpcCall(url, method, params, ms = 20000, tries = 2) {
  let lastErr = null;
  for (let t = 0; t < tries; t++) {
    try {
      const r = await post(url, { jsonrpc: "2.0", id: 1, method, params }, ms);
      if (r.j?.result !== undefined && r.j?.result !== null) return r.j.result;
      lastErr = String(r.j?.error?.message ?? r.txt ?? "no-result").slice(0, 160);
    } catch (e) { lastErr = String(e?.message ?? e).slice(0, 160); }
    if (t < tries - 1) await new Promise(res => setTimeout(res, 700 * (t + 1)));
  }
  throw new Error(url + " -> " + lastErr);
}

// קריאת מצב בודדת (balance וכו') — כל צומת שיענה בסדר
async function baseCall(method, params, ms = 20000) {
  let lastErr = null;
  for (const url of BASE_RPCS) {
    try { return await rpcCall(url, method, params, ms); }
    catch (e) { lastErr = String(e?.message ?? e); }
  }
  throw new Error(lastErr ?? "all-rpcs-failed");
}

const receipt = { at: new Date().toISOString(), verdict: null, supply: {}, listings: { lumiere: {} }, income: {}, failures: [], warnings: [] };

console.log("== demand-income autopilot ==");

// ---------- supply: door ----------
console.log("[supply/door]");
try {
  const h = await j(DOOR + "/health", 20000);
  receipt.supply.doorHealth = h.s === 200 && h.j?.health === "ok";
  if (receipt.supply.doorHealth) ok("health ok (ver " + h.j.ver + ")"); else fail("door/health: " + h.s + " " + (h.txt || "").slice(0, 60));
  const root = await j(DOOR + "/", 20000);
  if (root.s === 402) ok("GET / -> 402"); else fail("door GET /: " + root.s);
  const scan = await j(DOOR + "/scan", 20000);
  if (scan.s === 402) ok("GET /scan -> 402"); else fail("door GET /scan: " + scan.s);
  receipt.supply.doorChallenges = root.s === 402 && scan.s === 402;
  const wk = await j(DOOR + "/.well-known/x402-service.json", 15000);
  receipt.supply.doorManifest = wk.s === 200;
  if (wk.s === 200) ok("manifest ok"); else fail("door manifest: " + wk.s);
} catch (e) { fail("door: " + String(e).slice(0, 100)); receipt.supply.doorHealth = false; }

// ---------- supply: three.ws ----------
console.log("[supply/three.ws]");
try {
  const lib = await j("https://three.ws/api/x402/agents", 15000);
  const list = lib.j?.services ?? lib.j?.agents ?? lib.j ?? [];
  const arr = Array.isArray(list) ? list : Object.values(list);
  const ours = arr.filter(x => JSON.stringify(x).includes("a6ac2de2") || JSON.stringify(x).includes("c55d08ce"));
  receipt.supply.threeWsLibrary = lib.s === 200;
  receipt.supply.threeWsOurs = ours.length;
  if (lib.s === 200 && ours.length === 2) ok("library " + arr.length + " network / " + ours.length + " ours");
  else fail("three.ws library: " + lib.s + ", ours=" + ours.length);
  let chal = true;
  for (const id of OUR_AGENTS) {
    const r = await post("https://three.ws/api/x402/agents/" + id, { message: "alive-probe" }, 15000);
    if (r.s === 402) ok("agent " + id.slice(0, 8) + " -> 402"); else { chal = false; fail("three.ws agent " + id.slice(0, 8) + ": " + r.s); }
  }
  receipt.supply.threeWsChallenges = chal;
} catch (e) { fail("three.ws: " + String(e).slice(0, 100)); receipt.supply.threeWsChallenges = false; }

// ---------- listings ----------
console.log("[listings]");
try {
  const a = await j("https://the402.dev/api/listings?q=three.ws");
  const b = await j("https://the402.dev/api/listings?q=saos-x402-door");
  const items = [...(a.j?.items ?? []), ...(b.j?.items ?? [])];
  const payable = items.filter(i => i.verdict === "payable").length;
  receipt.listings.the402 = { total: items.length, payable };
  if (payable >= 4) ok("the402: " + payable + "/" + items.length + " payable"); else fail("the402: " + payable + "/" + items.length + " payable");
} catch (e) { fail("the402: " + String(e).slice(0, 100)); receipt.listings.the402 = null; }

try {
  const r = await j(TRUE402);
  receipt.listings.true402 = r.s === 200 && Boolean(r.j?.id);
  if (receipt.listings.true402) ok("true402 registered"); else fail("true402: " + r.s);
} catch (e) { fail("true402: " + String(e).slice(0, 100)); receipt.listings.true402 = false; }

// lumiere = מוניטור-אמון חיצוני. כשל שלו = אזהרה תיעודית, לא RED שלנו (03.12: התאוששות
// נמדדה — score 74/C ל-/scan; ה-hang היה חולף). ניסיון-כפול לפני אזהרה.
try {
  const r = await jRetry("https://lumierepaycheck.org/v1/sellers/three.ws");
  const eps = r.j?.endpoints ?? [];
  const ours3 = eps.filter(e => e.url.includes("a6ac2de2") || e.url.includes("c55d08ce"));
  receipt.listings.lumiere.threeWs = { listed: ours3.length, grades: ours3.map(e => e.grade + "/" + e.verdict) };
  if (ours3.length === 2) ok("lumiere three.ws: " + ours3.length + " listed (" + ours3.map(e => e.grade).join(",") + ")");
  else warn("lumiere three.ws: " + ours3.length + "/2 listed");
} catch (e) { warn("lumiere three.ws: " + String(e).slice(0, 100)); receipt.listings.lumiere.threeWs = null; }

for (const p of ["/", "/scan"]) {
  try {
    const r = await jRetry("https://lumierepaycheck.org/v1/score?url=" + encodeURIComponent(DOOR + p));
    const monitored = r.s === 200 && r.j?.grade !== undefined;
    const key = p === "/" ? "door" : "doorScan";
    if (monitored) {
      receipt.listings.lumiere[key] = r.j.grade + "/" + r.j.verdict;
      ok("lumiere " + key + ": " + r.j.grade + "/" + r.j.verdict);
    } else if (r.j?.intake?.status === "queued" || r.j?.error === "not_monitored") {
      receipt.listings.lumiere[key] = "queued";
      warn("lumiere " + key + ": intake queued (this run re-queued; joins catalog within ~10min)");
    } else {
      receipt.listings.lumiere[key] = null;
      warn("lumiere " + key + ": " + r.s + " " + JSON.stringify(r.j).slice(0, 60));
    }
  } catch (e) { warn("lumiere door" + p + ": " + String(e).slice(0, 80)); receipt.listings.lumiere[p === "/" ? "door" : "doorScan"] = null; }
}

// ---------- income on-chain ----------
console.log("[income/on-chain]");
try {
  const bal = await baseCall("eth_call", [{ to: USDC_BASE, data: "0x70a08231" + ANCHOR.slice(2).padStart(64, "0") }, "latest"]);
  receipt.income.anchorUsdc = Number(BigInt(bal)) / 1e6;
  ok("ANCHOR USDC: " + receipt.income.anchorUsdc);
} catch (e) { fail("ANCHOR balance: " + String(e).slice(0, 100)); receipt.income.anchorUsdc = null; }

try {
  // סריקת יומנים מצומת יחיד: ה-head וכל הצ'אנקים מאותה נקודת אמת. אם הצומת
  // מפגר/מתנתק — מעבר לצומת הבא והתחלה מחדש (חלון 24h נקי מעיוותי בין-צמתי).
  const scanOn = async (url) => {
    const head = hexToNum(await rpcCall(url, "eth_blockNumber", [], 15000));
    if (!Number.isFinite(head) || head <= 0) throw new Error(url + " -> bad head");
    const fromN = Math.max(0, head - 43200);
    const CH = 4999;
    let settlements = 0, usd = 0, chunks = 0;
    for (let f = fromN; f < head; f += CH + 1) {
      const req = (from, to) => rpcCall(url, "eth_getLogs", [{
        fromBlock: "0x" + from.toString(16), toBlock: "0x" + to.toString(16),
        address: USDC_BASE,
        topics: [TRANSFER_TOPIC, null, "0x000000000000000000000000" + ANCHOR.slice(2)],
      }], 25000);
      let to = Math.min(f + CH, head);
      let logs;
      try { logs = await req(f, to); }
      catch (e) {
        // ה-head של הצומת זז (עומס/reorg) — חידוש head, קיצוץ לפי המציאות, ניסיון אחרון
        const fresh = hexToNum(await rpcCall(url, "eth_blockNumber", [], 15000));
        if (!Number.isFinite(fresh) || fresh <= f) throw new Error(url + " -> head collapsed below window: " + fresh);
        to = Math.min(to, fresh - 1);
        logs = await req(f, to);
      }
      chunks++;
      for (const l of logs ?? []) { const v = Number(BigInt(l.data)) / 1e6; if (v > 0) { settlements++; usd += v; } }
    }
    return { settlements, usd: Math.round(usd * 1e6) / 1e6, windowBlocks: head - fromN, chunks, node: url };
  };
  let res = null, lastErr = null;
  for (const url of BASE_RPCS) {
    try { res = await scanOn(url); break; }
    catch (e) { lastErr = String(e?.message ?? e); console.log("  ! node failed, switching: " + lastErr.slice(0, 130)); }
  }
  if (!res) throw new Error(lastErr ?? "all nodes failed");
  receipt.income.in24h = { settlements: res.settlements, usd: res.usd, windowBlocks: res.windowBlocks, chunks: res.chunks, node: res.node };
  ok("income 24h: " + res.settlements + " settlements, $" + res.usd + " (" + res.chunks + " chunks @ " + res.node.replace("https://", "") + ")");
} catch (e) { fail("income scan: " + String(e).slice(0, 160)); receipt.income.in24h = null; }

try {
  const solUsdc = async (addr) => {
    const r = await post("https://api.mainnet-beta.solana.com", { jsonrpc: "2.0", id: 1, method: "getTokenAccountsByOwner", params: [addr, { mint: USDC_SOL_MINT }, { encoding: "jsonParsed" }] }, 15000);
    return (r.j?.result?.value ?? []).reduce((s, a) => s + Number(a.account.data.parsed.info.tokenAmount.uiAmount || 0), 0);
  };
  receipt.income.solana = { v1Usdc: await solUsdc(SOL_V1), v2Usdc: await solUsdc(SOL_V2) };
  ok("Solana vaults USDC: V1=" + receipt.income.solana.v1Usdc + " V2=" + receipt.income.solana.v2Usdc);
} catch (e) { fail("solana vaults: " + String(e).slice(0, 100)); receipt.income.solana = null; }

// ---------- verdict + receipt ----------
// RED = רק כשלי-האספקה-שלנו. אזהרות-חוץ (lumiere) נרשמות אך לא מכתימות את הפסוק.
receipt.verdict = failures.length === 0 ? "GREEN" : "REDx" + failures.length;
receipt.failures = failures;
receipt.warnings = warnings;

const fs = await import("node:fs/promises");
const path = await import("node:path");
const stateDir = path.join(import.meta.dirname, "state");
await fs.mkdir(stateDir, { recursive: true });
const stamp = receipt.at.replace(/[:.]/g, "-");
const file = "demand-autopilot-" + stamp + ".json";
await fs.writeFile(path.join(stateDir, file), JSON.stringify(receipt, null, 1) + "\n");
await fs.writeFile(path.join(stateDir, "demand-autopilot.json"), JSON.stringify(receipt, null, 1) + "\n");

console.log("");
console.log("VERDICT: " + receipt.verdict + (failures.length ? "\n" + failures.map(f => "  X " + f).join("\n") : " — rail live, demand is the market's"));
if (warnings.length) console.log("WARNINGS (external, not ours):\n" + warnings.map(w => "  ! " + w).join("\n"));
console.log("receipt: ops/state/" + file + " + ops/state/demand-autopilot.json");
process.exit(failures.length ? 1 : 0);
