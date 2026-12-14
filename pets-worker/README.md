# krav0n-pets — השרת של חיות המחמד

השרת הזה מקבל מ-Streamer.bot את הקניות מחנות הנקודות בקיק, ושומר את כל החיות.
הדף באתר: https://krav0n.github.io/pets.html

## העלאה לקלאודפלייר (פעם אחת, בערך 10 דקות)

1. **יצירת מסד נתונים:** בלוח הבקרה של Cloudflare נכנסים ל-**Storage & Databases → D1 SQL Database → Create**.
   השם: `krav0n-pets`. לא צריך ליצור טבלאות, השרת יוצר אותן לבד.
2. **יצירת ה-Worker:** נכנסים ל-**Workers & Pages → Create → Worker**.
   השם: `krav0n-pets`. לוחצים Deploy, ואז **Edit code**.
   מוחקים את כל מה שכתוב שם, מדביקים את כל התוכן של `src/index.js` ולוחצים **Deploy**.
3. **חיבור מסד הנתונים:** ב-Worker נכנסים ל-**Settings → Bindings → Add → D1 database**.
   Variable name: `DB`. Database: `krav0n-pets`.
4. **מפתחות:** ב-Worker נכנסים ל-**Settings → Variables and Secrets → Add**, ומוסיפים שני משתנים מסוג **Secret**:
   - `BOT_KEY`: טקסט ארוך ואקראי. הוא נכנס לכתובת ש-Streamer.bot קורא לה.
   - `ADMIN_KEY`: טקסט ארוך ואקראי אחר. איתו נכנסים לניהול בכתובת `pets.html#admin`.
5. **בדיקה:** פותחים את כתובת ה-Worker (למשל `https://krav0n-pets.<שם>.workers.dev`).
   אם הכול תקין יופיע `{"ok":true,"service":"krav0n-pets"}`.
6. **חיבור לאתר:** ב-`js/config.js` שמים את הכתובת ב-`petsApi`. אפשר גם לשלוח את הכתובת ל-Claude והוא יעדכן.

## עדכון הקוד של השרת

כשהקוד ב-`src/index.js` משתנה: נכנסים ל-Worker ‏`krav0n-pets` ← **Edit code**, מוחקים הכול, מדביקים את התוכן החדש של `src/index.js` ולוחצים **Deploy**.
מסד הנתונים לא משתנה, והחיות הקיימות נשארות כמו שהן.

## הגדרה בקיק וב-Streamer.bot

1. **בקיק:** יוצרים פרס בחנות הנקודות בשם **"גדלו את החיה!"**, במחיר 1000 נקודות, עם **בקשת טקסט מהצופה** (הצופה כותב שם את הקוד שלו).
2. **ב-Streamer.bot:** יוצרים פעולה (Action) עם טריגר **Kick → Channel Reward → Reward Redemption** לפרס הזה.
   - תת-פעולה **Core → Network → Fetch URL**, עם הכתובת שמופיעה ב-`pets.html#admin` (כפתור "העתקה"). שומרים את התשובה במשתנה `petResult`.
   - אחר כך מוסיפים **If/Else** על `petResult`:
     - אם התשובה מכילה `BAD_CODE`: הקוד לא נכון. שולחים לצופה הודעה עם הקישור לדף.
     - אם התשובה מכילה `HAS_PET`: לצופה כבר יש חיה חיה. מחזירים לו את הנקודות בקיק.
     - אם התשובה היא `OK`: הביצה מחכה לצופה באתר.

## הכללים

| נושא | מה קורה |
|---|---|
| חיה לכל צופה | אחת בכל פעם, לפי שם המשתמש בקיק |
| ירידה בשעה, כשהחיה ערה | שובע 4%, שמחה 4.5%, אנרגיה 3%, ניקיון 2.5% |
| ירידה בשעה, כשהחיה ישנה | שובע 1.5%, שמחה 1%, ניקיון 1%. האנרגיה עולה 15% בשעה |
| שינה | כשהאנרגיה מגיעה ל-0 החיה נרדמת לבד, וכשהיא מגיעה ל-100 החיה מתעוררת |
| שלבי גדילה | 8 שלבים לפי שעות של טיפול טוב: התחלה (0), תינוק (שעה), צעיר (24), מתבגר (48), בוגר (72), ותיק (120), אגדי (168 = שבוע), מיתולוגי (336 = שבועיים) |
| התחלה טבעית | דגים, דג נופח, סוסון ים, תמנון, סרטן, קיפוד ים וכוכב ים: ביצת מים. צב ים ופינגווין: ביצה בקן (חול / קרח). כריש ומנטה ריי: נרתיק ביצה. מדוזה: פוליפ. לווייתן, דולפין, כלב ים ולוטרת ים: גור, בלי ביצה (`originType` ב-API) |
| תזונה | בשלב ההתחלה ביצה / נרתיק / פוליפ מקבלים זרם חמצן ובועות 🫧. גורים של יונקים ימיים שותים חלב אם 🍼 עד סוף שלב תינוק. אחר כך כל חיה אוכלת את המזון הטבעי שלה (`diet` ב-API) |
| מוות | שובע, שמחה או ניקיון ב-0 = החיה חולה. אחרי 48 שעות במצב הזה היא מתה, וצריך לקנות שוב עם אותו קוד |
| ניהול | `pets.html#admin`: רשימת כל החיות, מילוי והחייאה, מחיקה, חיה במתנה בלי נקודות, שינוי הגודל (השלב) של חיה, החלפת סוג החיה, ויומן פעולות. רק עם `ADMIN_KEY` |

החשבון החינמי של D1 מספיק בשפע: עד 100 אלף כתיבות ביום.

## Login with Kick (optional until AUTH_SECRET is set)
Secrets (set them yourself in Cloudflare → Worker → Settings → Variables and Secrets):
`KICK_CLIENT_ID`, `KICK_CLIENT_SECRET` (pets worker) and `AUTH_SECRET` (same long random value in the pets worker AND the canvas worker).
Kick app redirect URI: `https://krav0n-pets.tr1xergggg.workers.dev/auth/kick/callback`, scope `user:read` only.
Streamer.bot for the canvas shop: `.../api/redeem?key=KEY&type=personal&minutes=30&user=%user%` (no code needed once the viewer logged in; time bought earlier is kept for 14 days).

**No codes any more.** Pets belong to the Kick account that logs in. Streamer.bot: `/api/redeem?key=BOT_KEY&user=%user%` (nothing else).

## חיבור ישיר לקיק, בלי Streamer.bot (עובד גם כשהמחשב כבוי)

קיק שולח כל קנייה בחנות הנקודות ישר לשרת הזה. השרת נותן ביצה על **"גדלו את החיה!"**, ומעביר את פרסי הקנבס (ציור אישי / פתוח לכולם) לשרת הקנבס.
אם לצופה כבר יש חיה, השרת מנסה להחזיר לו את הנקודות. זה עובד רק אם בפרס בקיק **לא** מסומן "דילוג על תור הבקשות".

1. **עדכון הקוד:** מדביקים את `src/index.js` החדש ב-Worker ‏`krav0n-pets` ולוחצים Deploy.
2. **חיבור לשרת הקנבס:** ב-Worker ‏`krav0n-pets` נכנסים ל-**Settings → Bindings → Add → Service binding**.
   Variable name: `CANVAS`. Service: `krav0n-canvas`.
3. **מפתח הקנבס:** ב-**Settings → Variables and Secrets** מוסיפים Secret בשם `CANVAS_BOT_KEY`.
   הערך הוא מה שמופיע אחרי `key=` בכתובות של Streamer.bot ב-`canvas.html#admin`.
4. **בקיק:** ב-kick.com/settings/developer ← האפליקציה:
   - מסמנים את ההרשאות `user:read`, `events:subscribe`, `channel:rewards:read`, `channel:rewards:write`.
   - מפעילים **Webhooks** עם הכתובת `https://krav0n-pets.tr1xergggg.workers.dev/kick/webhook`.
5. **הפעלה:** פותחים `https://krav0n-pets.tr1xergggg.workers.dev/auth/kick/owner?key=ADMIN_KEY` ומתחברים עם החשבון **krav0n**.
   צריך להופיע "✅ מחובר!".
6. **מכבים ב-Streamer.bot** את הפעולות של החיה ושל הקנבס. אחרת כל קנייה תיספר פעמיים.

בדיקה: `https://krav0n-pets.tr1xergggg.workers.dev/kick/status?key=ADMIN_KEY` מראה את הקניות האחרונות שהגיעו מקיק.
אם שם הפרס בקיק לא מכיל "קנבס" או "ציור", מוסיפים משתנים `CANVAS_PERSONAL_REWARD` / `CANVAS_ALL_REWARD` עם השם המדויק.
