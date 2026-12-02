# המשימה — ריבונות הכנסה על השרשרת

> נכתב 01.12.2026, 14:2x UTC. כל שורה מסתמכת על מדידה חיה ראשונה-יד שבוצעה באותו היום
> (לא על היסטוריה כתובה, לא על צילומי-מסך, לא על טענות). חוק העל: **מודדים — לא טוענים**.

## 1. הגדרת המשימה

הכנסה אמיתית בשרשרת, **ללא KYC, ללא משמרת אצל צד שלישי, ללא תלות בספק יחיד**:
סוכנים/בני אדם משלמים USDC פר-קריאה (x402) → הכסף נוחת ישירות לארנקים שלנו על השרשרת.
אפס Stripe. אפס חשבונות. השרשרת היא האמת היחידה.

## 2. מצב חי (נמדד 01.12, ראשונה-יד)

| מסילה | מצב | הקבלה |
|---|---|---|
| EVM — הדלת `saos-x402-door.onrender.com` | **חי** — /health ok (aud-2), GET / → 402 תקין, /scan → 402 תקין, manifest /.well-known → 200 | מדידה חיה 14:07–14:23 UTC |
| Solana — שני סוכנים ב-three.ws | **חיים** — שניהם 402; 4 שירותים ברשת, 2 שלנו | מדידה 14:21 UTC |
| גילוי — the402.dev | **חי** — 4/4 רישומים, כולם `payable` | מדידה 14:21 UTC |
| גילוי — true402.dev | **רשום** (manifest מוגש מהדלת עצמה) | 14:21 UTC |
| גילוי — lumiere | נקודות three.ws: 4 באינדקס (C/caution — `paidTested:false`); **הדלת `/` נכנסה לקטלוג** (insufficient_data, score 74); **`/scan` נדחה על-ידי האינטייק** (`rejected_recently`) — שורש-הבעיה נמצא והתיקון מוכן: PR #1 במראה הדלת | 14:22–14:45 UTC |
| גילוי — 3 PR-ים חיצוניים (awesome-x402 #2410, BankrBot/skills #882, x402-registry #56) | פתוחים, ממתינים למתחזקים. פינג ×2 כבר נעשה — **פינג שלישי = ספאם, לא נעשה** | GitHub API 14:08 UTC |
| אוף-רמפ — bridge-probe | **חי** — GitHub Actions כל 6 שעות, קבלה אחרונה 12:06 UTC היום | run #22 |
| **הכנסה בפועל** | **$0.00** — ANCHOR `0x01Bd…8B37` מחזיק 0.000011 USDC (אבק, לא הכנסה); כספות Solana: 0 USDC | 2 RPC-ים עצמאיים + Blockscout, 14:22 UTC |

## 3. הצוואר של הבקבוק — האמת הלא-נוחה

הצינור חי ותקין מקצה לקצה: אתגר → תשלום → מסירה → קבלה → (redeem לכל כשל תעבורה).
**מה שחסר הוא ביקוש** — אף קונה עדיין לא שילם. הנדסה לא יכולה לייצר קונים; היא יכולה רק
לוודא שכל קונה פוטנציאלי: (א) מוצא אותנו, (ב) מאמין (מדדים ציבוריים), (ג) מקבל מסירה מובטחת.
זה בדיוק מה שנשאר לעשות — וזה מה שמבוצע להלן.

## 4. המסלול הקריטי להכנסה ראשונה

1. **הלופ בגיט — לא בסנדבוקס** (בוצע 01.12): אוטופיילוט הביקוש-הכנסה רץ בתור GitHub Action
   כל 6 שעות (`demand-autopilot.yml`), כותב קבלות ל-`ops/state/` ומודד את הכל מ-API-ים ציבוריים.
   הסנדבוקס נמחק? הלופ ממשיך. זו הנקודה שהוכחה ככשל-עיצוב קריטי עד היום (העותק המקומי מת
   עם כל מיחזור).
2. **אפליקציית הטלפון נושאת מצב חי** (בוצע 01.12): הקטלוג ב-GitHub Pages מודד בזמן-אמת מה-the402
   (client-side, CORS פתוח) ומציג את קבלות הלופ (same-origin) — אפס צילומי-מסך מתים, אפס מספרים
   ישנים. כל מבקר רואה את האמת של עכשיו.
3. **lumiere — מה-caution אל ה-proceed**: הדלת `/` נכנסה לקטלוג (14:45 UTC, insufficient_data — צובר בדיקות).
   **`/scan` נדחה** — שורש-הבעיה נמצא ונמדד: POST עם גוף-בדיקה חזר 400 לפני אתגר-ה-402, בניגוד לחוק של
   הדלת עצמה ("challenge precedes validation" — המוצר הראשי עומד בו, ולכן עבר אינטייק).
   **התיקון מוכן ומאומת (13/13 עוברים): PR #1** — `saos-x402-door-public#1`. מיזוג = פריסה מחדש
   ב-Render (החלטת בעלים בלבד); אחרי הפריסה הלופ ירשום את /scan מחדש בכל סבב עד כניסה, ואז GREEN.
4. **3 ה-PR-ים** — בידי מתחזקים חיצוניים. לא שלנו להאיץ. כשימוזגו — הלופ ימדוד את ההשפעה.
5. **הקניה הראשונה** — אירוע שוק; לא מזייפים ולא קונים מעצמנו כדי "לצבוע" מספרים.
   כשתגיע — תימדד מהשרשרת ותירשם בקבלה. המערכת כבר מוכנה לקבל אותה: 6 רישומים תקינים,
   fail-closed, /redeem מבטיח שאף תשלום לא אובד.

## 5. חוקי-ברזל (נשארים בתוקף)

1. אפס מפתחות/סודות בגיט ובלוגים. 2. אפס KYC. 3. fail-closed — אין עבודה בלי תשלום מאומת.
4. אין מיזוג/פריסה בלי הבעלים (הפריסות החיות הקיימות — Render + Pages — ממשיכות כסדרן).
5. שינויי גיט עם קבלות. 6. **השרשרת היא האמת היחידה** — כל מספר במערכת מגיע ממדידה חיה.

## 6. חלוקת העבודה — מה רק הבעלים יכול

- לאשר מיזוגים ופריסות חדשות (כולל שינויים בדלת עצמה).
- לחתום מהטלפון בלבד (אם ירצה מבחן קצה-לקצה עצמאי: קריאה אחת $0.01 מארנק נפרד אל /scan —
  ואז הקבלה הראשונה בהיסטוריה תימדד בשרשרת ותופיע בלופ).
- החלטות מחיר ומוצר.
- מה שלא רשום כאן — אוטונומי של הלופ: מדידה, רישום-מחדש של תורי-אינטייק, קבלות, דיווח אמת.

## 7. עדכון 02.12 (13:2x–16:2x UTC) — השלמת-העבודה שנותרה

בוצע ונמדד חי, בהרשאת בעלים («תדאג להשלים את מה שצריך כדי שתוכל בוודאות להבטיח וגם לקיים»):

- **פריסת התיקון אומתה-חיה**: הסנכרון master→main (6269a97, 12:58 UTC) נפרס ב-Render —
  POST /scan מחזיר 402 לפני ולידציה (נמדד ידנית), /.well-known/x402-service.json + x402.json → 200.
- **סבב לולאה מיידי הופעל (workflow_dispatch) והפיק קבלה GREEN — failures: [] לראשונה**:
  /scan נכנס לקטלוג Lumière (`?/insufficient_data` — צובר בדיקות, כמו `/` לפניו).
- **door-keepalive** (commit 8db3494): ping /health כל ~7 דק' מתוך הגיט — Render free נרדם
  אחרי 15 דק' חוסר-פעילות; נמדד: בקשה ראשונה אחרי ~13 דק' שקט = 17.3 שנ', חמה = 0.2–0.5 שנ'.
  ריצה #1 אומתה ירוקה. אפס מפתחות, אפס כתיבות-גיט — היסטוריית הריצות היא הראיה.
- **צי-Steem בדיקת-אמת** (RPC ציבורי api.steemit.com): headcorner 54.4 STEEM + 30.3 SBD,
  cornerstone 49.8 + 39.5 — הכספים במקום (מדגם 6 מ~24).
- **3 ה-PR-ים החיצוניים נבדקו**: פתוחים, אין דרישות-מתחזק (שתי התגובות = הפינגים שלנו). לא מאיצים — פינג שלישי = ספאם.

מצב-סוף: הצינור חי, חם, רשום ב-6 נקודות-גילוי, ומודד את עצמו כל 6 שעות מתוך הגיט (קבלה ב-`ops/state/`).
מה שנותר מחוץ להשגת-הנדסה: קונה ראשון (אירוע שוק), מיזוגי-מתחזקים, ובדיקת-קצה-לקצה בתשלום אמיתי —
פעולת בעלים בלבד ($0.01 מארנק נפרד מהטלפון; תימדד בשרשרת ותופיע בקבלה).

---
*למדידה חיה עכשיו: `node ops/demand-autopilot.mjs` (בכל סביבה עם Node, ללא מפתחות) —
או פתח את אפליקציית הטלפון: `https://mnhmpnsw-ui.github.io/x402-services/` — מצב-חי למעלה.*


## 02.12 ערב — ביקורת-חוזרת מלאה (צו בעלים: "בחן היטב את מה שעשית שוב לפני שנמשיך")

בוצעה בדיקה מלאה מול הענן — git הוא מקור האמת, הסנדבוקס אינו ראיה. שלושה ליקויים
אמיתיים נמצאו ותוקנו, כל אחד עם מקור-בקוד ואימות בפועל:

1. **cron מתוזמן של GitHub מתעכב ב-~2.5 שעות** (מדידה ישירה מהיסטוריית הריצות:
   bridge-probe cron 00:23 → רץ 02:46, 06:23 → 08:58; demand-autopilot cron 12:53 →
   15:05). משמעות: door-keepalive "*/7" היה מגיע פעם בשעתיים במקרה הטוב — הדלת
   הייתה נרדמת, והבטחת "הדלת תמיד ערה" לא הייתה מתקיימת בפועל.
   **תיקון (f108fb2): שרשרת self-dispatch.** כל ריצה: ping, המתנה 4 דק', ping,
   ואז הזנקת הריצה הבאה ב-workflow_dispatch — אירוע dispatch לא עובר בתור ה-cron
   ומתחיל בשניות. מנע-כפילוּת: רק החוליה החדשה-ביותר (לפי created_at) מזניקה;
   שרשרות מקבילות מקריות מתכנסות לאחת. ה-cron (*/7) נשאר כרשת-תחייה.
   **אומת: 3 הזנקות-עצמיות רצופות — 16:53:50 → 16:57:58 → 17:02:09, כולן ירוקות,
   מחזור ~4:10 דק'.** דלת חמה בבדיקה: 200 בתוך 0.2 שנ'. גבול-כנות: יציבות-על-זמן
   ורשת-התחייה טרם נבדקו בהרג-מכוון; נפילת שרשרת בהחלט תיראה בהיסטוריית הריצות,
   וההתאוששות הגרועה ביותר היא חלון ~2.5 שעות עד תחיית ה-cron — שבו הדלת עלולה
   לעבור cold-start של ~17 שנ' (מדוד) אך ממשיכה להגיש 402 ולשרת.
2. **סריקת ההכנסות נשברה אינטרמיטנטית** (runs #2/#3/#4/#6 אדומים: "block range
   extends beyond current head: requested 65167" — מספר בלוק ~65,167,XXX שנחתך
   ע"י slice(0,60) של הודעת השגיאה). שורש כפול: ה-head נקרא מצומת אחד וה-getLogs
   נשלח למשנהו (פערי סנכרון בין-צמתיים), ו-mainnet.base.org מגביל קצב אינטרמיטנטית
   ("request limit reached" — שוחזר חי פעמיים: מקומית וב-CI).
   **תיקון (99f3df3): הסריקה כולה מצומת יחיד** (head וכל 9 הצ'אנקים מאותה נקודת
   אמת), 4 צמתים (mainnet.base.org, base.publicnode.com, base.drpc.org,
   base.meowrpc.com — כולם נבדקו-חי; 1rpc.io/base מוגבל-שימוש, rpc.base.org לא
   עונה), ניסיון חוזר לכל צ'אנק עם חידוש-head וקיצוץ טווח, הודעות שגיאה 160 תווים.
   **אומת פעמיים: בריצה #7 (CI) mainnet נתקל בהגבלת-קצב באמצע הסריקה → החלפה
   אוטומטית ל-publicnode → 9 צ'אנקים, מדידה ירוקה.**
3. **קבלה ירוקה אבודה במרוץ git** (בריצה #7: המדידה GREEN אך דחיפת הקבלה נדחתה —
   bridge-probe הופעל מאותו push-אירוע ודחף ל-main שניות קודם).
   **תיקון (5aff599): על דחיית push — pull --rebase --autostash + ניסיון חוזר ×3.**
   **אומת: ריצה #8 = success, קבלה GREEN על main (ef984f2), failures:[] — הסריקה
   המחוזקת מסמנת GREEN ב-CI, עם שדה node חדש בקבלה לשקיפות מלאה.**

כל השאר אומת תקין בענן בביקורת זו: דלת-Render חיה (GET / → 402 עם אתגר x402 v1+v2,
500000 יחידות = $0.50 USDC-Base ל-ANCHOR; GET /scan → 402; /health → 200);
main בדלת = 6269a97 (תיקון /scan בפריסה); the402 4/4 payable; true402 רשום; Lumière
2 agents + door/doorScan C/caution; שלושת ה-PR החיצוניים פתוחים ואין דרישות-מתחזק
(xpaysh/awesome-x402 #2410, BankrBot/skills #882, X402blockchains/x402-registry #56);
אפליקציית-הטלפון 200.

הכנסה: $0.00 — נמדדת מהשרשרת בכל סבב, כנה כשהיא אפס. מה שכן מובטח ומוכח עכשיו:
הצינור חי, הדלת ערה (שרשרת פועמת כל ~4 דק', מאומתת), המדידה חסינה לצמתים
עצלים ולהגבלות-קצב, וכל כשל עתידי ייראה בקבלה בתוך 6 שעות — לא במילים, ב-RED.

## 02.12 · 19:2x — owner authorized the key-touch lane; first-paid-call went from "owner-only" to "deposit-and-forget"

Owner order (Hebrew, this round): «אתה יכול לגעת תעשה את זה ודחוף אם אתה פותח מפתחות חייב גיבוי מקצועי בכספת בגיט וכו' שלא ימחק עם הסנדבוקס תפעיל את הכל ודחוף» — touch authorized, keys must be vault-backed in git, activate everything, push.

Executed (all measured, nothing claimed):

- **Vault chain unsealed live**: owner-uploaded GEN-3 credential (upload/Titirotachgit.secret, sha256 fp 796d88b8) → wrap → P2 → live-vault-bundle opened (17 key files: x402-rail v1+v2 wallets + three.ws keys + vapi EVM). Zero plaintext printed anywhere; every file triaged via a public-field-only walker.
- **Funding census, on-chain, all empty**: ANCHOR 0.000011 USDC (dust) · 9qvX 0/0 · V1 944NBBi1 0/0 · V2 8i4o24yK 0/0 · vapi-evm 0xbe603d06… 0/0 · fresh buyer 0 by definition. The honest verdict: the $0.01 test is not key-blocked — it is **fund-blocked**. No engineering creates money.
- **Buyer wallet created + sealed**: 0x7f9b71aad68992e0b292908629567fc6b201210e (fresh OS entropy, python-derived, JS re-derived and cross-matched). Sealed GEN-3 P2/iter200000 in vault-home/custody-intake/x402-buyer-wallet-20261202T190837Z.enc, roundtrip-verified, INDEX primary entry (commit 42840d0). Survives every sandbox death.
- **Full E2E payer built**: ops/e2e-pay-test.mjs — keccak256 (validated against the standard vectors), secp256k1 ECDSA (pure JS — node:crypto pre-hashes ECDSA, unusable for raw digests: measured, not assumed), EIP-712 transferWithAuthorization, x402 v1 X-PAYMENT base64url → door POST /scan $0.01 → on-chain Transfer-event verification. --selftest: keccak OK · derivation OK (cross-language match) · sign/recover OK · low-s OK.
- **CI lane live**: Actions secret X402_BUYER_KEY (libsodium-sealed, write-only) + e2e-pay.yml hourly (cron :17). First live run #46950500303: selftest PASS, honest AWAITING-FUNDING receipt committed (c0e9243). The phone app now shows the E2E chip.
- **Law kept**: zero secrets in the repo (ciphertext-only in vault-home; the Actions secret is write-only server-side); receipts honest; fires ONCE (SUCCESS = permanent no-op; bounded blast radius: hot test wallet only).

**The single remaining atom**: deposit ≥0.02 USDC on Base to 0x7f9b71aad68992e0b292908629567fc6b201210e. The next hourly round then pays the door /scan $0.01, verifies the Transfer event buyer→ANCHOR on-chain, and commits the SUCCESS receipt — unattended.
