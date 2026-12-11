# ישיבת סוכנים כשיחה קולית חיה בוואטסאפ: בדיקת היתכנות (11/12/2026)

מיכאל, בשאלון (11/12/2026): רוצה ישיבת סוכנים כשיחה קולית חיה, כמו בוואטסאפ. מסמך מחקר בלבד: בלי בנייה, בלי שינוי הגדרות, בלי פנייה לספק, בלי הוצאה. הבדיקה בחשבון Meta הייתה קריאה בלבד (`wa_check`, GET).

## תשובה בשורה
אפשר טכנית בשיחה נכנסת (מיכאל מתקשר לעוזר), אבל היום חסומים שני תנאי סף שאינם קשורים לקוד: מגבלת ההודעות של המספר (TIER_250 מול 2,000 נדרשים) ואימות העסק ב-Meta. מעבר לזה צריך שרת מדיה (Cloudflare Workers לבד לא מסיים WebRTC), ואיכות העברית בקול חי לא מוכחת. המלצה: לא לבנות עכשיו; לסגור את תנאי הסף (בלי עלות קוד) ובינתיים לתת ישיבה כהודעה קולית (ראו סעיף 5).

## 1. WhatsApp Business Calling API (Cloud API) למספר של העוזר

**מצב המספר, נמדד חי ב-11/12/2026 (`wa_check`, קריאה בלבד):**

| פריט | ערך | משמעות |
|---|---|---|
| פלטפורמה ומצב | CLOUD_API, CONNECTED, אפליקציה LIVE | עומד בתנאי "מספר ב-Cloud API" |
| מנוי ל-webhook `calls` | כן (`app_sub.fields` כולל `calls`) | המנוי כבר קיים |
| `messaging_limit_tier` | **TIER_250** | מתחת לדרישת 2,000 נמענים ביום (ראו למטה) |
| אימות עסק | **לא עבר** (שגיאה 141010) | ב-`can_send` של ה-BUSINESS: LIMITED |
| SIP | לא מופעל (138024, 138025) | לא חובה: אפשר גם דרך Graph API |
| מספר | קו נייח 08-6808365 (DECISIONS 26/10/2026) | ראו אי-ודאות 2 |

**תנאים לפי התיעוד של Meta** ([Cloud API Calling](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling)):
- מספר ב-Cloud API (לא אפליקציית Business), הרשאת `whatsapp_business_messaging`, מנוי ל-`calls`, והפעלת Calling בהגדרות המספר.
- **מגבלת הודעות של לפחות 2,000 נמענים ייחודיים ביום.** אצלנו TIER_250. ב-30 הימים עד 26/10/2026 נשלחו 541 הודעות (DECISIONS 26/10/2026), כך שהעלאת הרמה לא תבוא מעצמה.
- **שיחה נכנסת (מיכאל מתקשר):** זמינה בכל מדינה ש-Cloud API זמין בה. **חינם**: "All user-initiated calls are free" ([תמחור](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/pricing/)).
- **שיחה יזומה מהעסק (העוזר מתקשר):** זמינה בכל מדינת Cloud API חוץ מארה"ב, קנדה, מצרים, וייטנאם וניגריה. ישראל לא ברשימת ההחרגות. דורשת הרשאה של המשתמש לכל שיחה, ובייצור: הרשאה אחת ליום ושתיים לשבוע לכל זוג עסק ומשתמש (בפרק אחד של אותו מסמך; יומן השינויים מדבר על 100 ליום, סתירה שלא נפתרה). שתי שיחות ברצף בלי מענה = הודעת "לשקול מחדש", ארבע = ביטול ההרשאה.
- **עלות:** שיחה יזומה מחויבת לפי משך, בפולסים של 6 שניות, לפי מדינת היעד ורמת נפח חודשית. **תעריף ישראל לא נמצא**: דף התמחור מפנה לטבלאות מטבע (USD ועוד) שלא נקראו ממנו. הודעת בקשת הרשאה מחויבת כהודעה רגילה. נדרש אמצעי תשלום (יש, 26/10/2026). הקלטה ותמלול של Meta חינם כרגע, "תמחור נפרד בעתיד".
- **מדיה:** WebRTC עם Opus (גם PCMA/PCMU נתמכים). בשיחה נכנסת: webhook עם SDP offer, העסק עונה `pre_accept` ואז `accept` עם SDP answer, ורק אחרי 200 OK מתחילים לשדר. חלון מענה של כ-30 עד 60 שניות ([שיחה נכנסת](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/user-initiated-calls)).
- **חלופה SIP:** Meta מדברת SIP/TLS עם שרת SIP של צד שלישי (`wa.meta.vc`), שרת אחד למספר, ובהפעלתה המספר עובד **רק** דרך SIP ([SIP](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/sip)).
- המסמכים לא מזכירים הגבלה על בוטים או בינה מלאכותית, ולא מציינים מגבלת שיחות במקביל (נבדק: לא נמצא, לא אומר שאין).

**אי-ודאות:**
1. האם דרישת 2,000 חלה גם על שיחה **נכנסת**. הדף מציג אותה כתנאי כללי ל-Calling; לא מצאתי פטור לשיחות נכנסות. להניח שחלה.
2. האם מספר **קו נייח** רשום ב-Cloud API יכול לקבל שיחות וואטסאפ. התיעוד לא מכסה את זה, ולא נבדק. מספר הבדיקה של Meta (+1 555) מחוץ לתחום: בשיחה יזומה ארה"ב וקנדה מוחרגות, וב"מספר בדיקה" Calling כבוי כברירת מחדל.
3. תעריף ישראל לדקה (שיחה יזומה): לא נמצא.
4. האם אימות העסק נדרש לשיחות. תיעוד Calling לא מזכיר זאת; Meta מציגה אותו כשגיאה במצב השליחה של העסק (141010), וזה עשוי לחסום בכל מקרה.

## 2. מה צריך בצד השרת לקול בזמן אמת, והאם Cloudflare מספיק

**הדרישה:** נקודת קצה WebRTC שעונה ל-SDP של Meta (ICE, DTLS-SRTP, Opus), ומעליה מודל שמבין עברית בזמן אמת ומדבר חזרה: זרם אודיו דו-כיווני, תגובה מתחת לשנייה בערך.

**Cloudflare, מה התיעוד אומר** ([Realtime](https://developers.cloudflare.com/realtime/), [SFU](https://developers.cloudflare.com/realtime/sfu/introduction/)):
- Realtime SFU הוא נתב מדיה לאפליקציות WebRTC שלכם. החיבור נעשה דרך ה-API ב-HTTPS, ו-SDP עובר דרך ה-backend שלכם. **התיעוד לא אומר שה-SFU מקבל offer שרירותי מצד שלישי כמו Meta**, ולא מציין שירות WebRTC צד-שרת לבוטים. לכן לא ידוע אם אפשר לחבר ישירות את Meta ל-SFU.
- יש **מתאם WebSocket** שמעביר PCM בשני הכיוונים בין ה-SFU לשירות חיצוני. זה מתאים לחיבור מודל קול (Workers או Durable Object שמחזיק WebSocket), אבל לא פותר את צד Meta.
- אין בתיעוד טלפוניה (SIP/PSTN) ב-Realtime.
- Workers לא מסיימים חיבור WebRTC בעצמם (אין UDP בשרת). זו מסקנה שלי מהארכיטקטורה, לא ציטוט מהתיעוד.

**מסקנה:** Cloudflare מספיק למוח (Workers, Durable Object, WebSocket, Workers AI או API חיצוני), אבל **כנראה לא מספיק לנקודת הקצה של Meta**. צריך אחד משני: (א) שרת מדיה קטן שמסיים WebRTC (תהליך תמיד דלוק, למשל מכונה קטנה; ב-`ACCOUNT-INVENTORY.md` יש מכונה `tapugan-claude` ב-Azure Israel Central, ייעודה אחר), או (ב) ספק שמסיים SIP או WebRTC מול Meta ומעביר לנו זרם אודיו ב-WebSocket (Twilio, Vonage ואחרים מפרסמים WhatsApp Calling; לא נבדק מי עובד עם מספר ישראלי).

**עלות משוערת של Cloudflare** ([תמחור SFU](https://developers.cloudflare.com/realtime/sfu/platform/pricing/)): 0.05 דולר לג'יגה יוצא, 1,000 ג'יגה בחודש חינם (משותף ל-SFU ול-TURN). אודיו Opus בסביבות 32 קילובית לשנייה הוא כ-14 מגה לשעה, כלומר זניח מול 1,000 ג'יגה (חישוב שלי, לא נתון מהתיעוד). Durable Objects: 100,000 בקשות ביום חינם (לפי דף התמחור הכללי, והמקורות סותרים קלות לגבי משך). הסעיף היקר הוא המודל, לא התשתית.

**המודל הקולי:** בפרויקט כבר יש מפתח Gemini, `TTS_MODEL` ותמלול `_stt.js`. Gemini Live API (אודיו PCM 16kHz פנימה, 24kHz החוצה, [תיעוד](https://aistudio.google.com/docs/live-api)) מציג עברית (`he`) בטבלת השפות של Firebase לפי חיפוש, אבל יש דיווח בפורום של Google על ירידה באיכות העברית בגרסה אחת ([פורום](https://discuss.ai.google.dev/t/gemini-live-3-8-feels-like-a-regression-for-hebrew/185811), דיווח משתמש ולא הצהרה של Google). **מחיר אודיו של Live API ושם המודל הנוכחי לא נמצאו**; חובה לבדוק לפני הערכת עלות.

## 3. חלופה: שיחת טלפון רגילה דרך ספק

**Twilio, ישראל** ([תמחור](https://www.twilio.com/en-us/voice/pricing/il), מתאריך אוקטובר 2026, דולרים):
- מספר מקומי נכנס: 5.50 לחודש ועוד 0.0107 לדקה. נייד: 15 לחודש ו-0.035 לדקה.
- שיחה יוצאת לישראל: קו נייח 0.0659 לדקה, נייד 0.1868 לדקה.
- **ConversationRelay** (STT, TTS ו-WebSocket לאפליקציה): 0.07 לדקה לפי [עמוד המחירים](https://twilio.com/en-us/products/conversational-ai/pricing) כפי שדווח בחיפוש, מעל דקות הקול.
- **עברית ב-ConversationRelay: לא מאומתת.** בטבלת ברירת המחדל של הקולות ([voice configuration](https://www.twilio.com/docs/voice/conversationrelay/voice-configuration)) אין שורה ל-he-IL. הספקים הרשומים: ElevenLabs, Google, Amazon Polly (קול) ו-Deepgram, Google (תמלול). לא נבדק אם Google STT דרך Twilio תומך בעברית שם.
- **הערכה לשיחה של 10 דקות** (נכנסת, מספר מקומי, בלי עלות מודל): 10 x (0.0107 + 0.07) = כ-0.81 דולר, ועוד 5.50 לחודש למספר. עם `<Connect><Stream>` ומודל קול משלנו (במקום ConversationRelay): כ-0.11 דולר לדקות הקול בלבד, ועוד עלות המודל (לא ידועה).
- Twilio נעצרה אצל מיכאל באימות זהות (DECISIONS 26/10/2026, פנייה 30075741). ספק אחר: לא נבדק.

**הבדל מהוואטסאפ:** בשיחת טלפון אין קישור לפרופיל וואטסאפ, איכות הקו נמוכה (8kHz), וצריך מספר ייעודי לשיחה ולאמת מי מתקשר (מיכאל בלבד).

## 4. המלצה ושלושה סיכונים

**לא לבנות עכשיו שיחה חיה.** ארבעה צעדים, לפי סדר:
1. **תנאי סף (בלי קוד):** אימות עסק ב-Meta ובדיקה אם `messaging_limit_tier` יכול לעלות מ-250. בלי אלה Calling עשוי להיחסם בכל מקרה. מי שעושה: מיכאל, אישור ב-Meta.
2. **לפני כל שרת:** לברר מול Meta (או בדיקה על המספר) אם קו נייח יכול לקבל שיחות וואטסאפ. אם לא, צריך מספר נוסף (הוצאה והחלטה של מיכאל).
3. **אם 1 ו-2 עברו:** ניסוי של יום: שיחה נכנסת בלבד (חינם), מודל Gemini Live, שרת מדיה קטן, שיחה אחת, מיכאל בלבד. מדידה: זמן תגובה ואחוז משפטים בעברית שהובנו נכון.
4. עד אז: ישיבה כהודעה קולית (סעיף 5).

**שלושה סיכונים:**
1. **תנאי סף שאינם בשליטתנו.** TIER_250 מול 2,000, אימות עסק שלא עבר, ואי-ודאות לגבי קו נייח. בנייה לפני שהם נסגרים עלולה להסתיים בשרת שאין איתו מה לעשות. הסימן: `wa_check` ממשיך להציג 141010 או TIER_250.
2. **איכות העברית בזמן אמת.** אין הוכחה ל-STT, TTS או Gemini Live בעברית בלי אנגלית באמצע (שמות מחלקות, מספרי NCR, מונחי ISO). ConversationRelay בלי עברית בטבלה, ויש דיווח על ירידה באיכות ב-Gemini Live. תשובה שגויה בקול, על נתון בטיחותי, קשה יותר לתפוס מאשר בטקסט. הסימן: ניסוי הצעד 3 מחזיר פחות מ-9 מתוך 10 משפטים נכונים.
3. **תשתית מדיה ותחזוקה, ופרטיות.** Cloudflare Workers לא מסיים WebRTC, ולכן נכנס רכיב תמיד דלוק (שרת או ספק), עם עלות, תקלות, ועוד ספק. בנוסף, אודיו של שיחה עם נתוני עובדים ותאונות זורם אל ספק מודל; נדרשת החלטה על הקלטה (Meta מציעה הקלטה חינם כרגע) ועל מה נשמר. הסימן: שיחה שנופלת או נקטעת במדידה, או הקלטה שנשמרה בלי החלטה.

## 5. מה אפשר כבר היום (לא נבנה; רק מה שמצאתי בקוד)
- ישיבת סוכנים **כהודעה קולית** בוואטסאפ: סיכום הסוכנים ב-TTS (קיים `TTS_MODEL`) ושליחה כמדיה (`_wa.js` מעלה מדיה בשורות 452 ו-488; לא בדקתי אם זה כולל אודיו). אין שיחה חיה, אבל יש קול. הוצע כרעיון 58 ב-`ideas-lab.md`.
- תמלול הודעה קולית נכנסת קיים בשרת (`functions/_stt.js`, נבדק 25/10/2026), אבל מיכאל ביקש להסיר את כפתור 🎤 בצ'אט כי "אין לזה משמעות" (DECISIONS 25/10/2026): כדאי לשאול אותו שוב אם קול חי נחוץ לו באמת, או שמדובר ב"שיחה" בלבד.

## מה לא נבדק
- תעריף ישראל לדקה בשיחה יזומה, מחיר אודיו של Gemini Live, שם המודל הנוכחי.
- עברית ב-Twilio ConversationRelay וב-STT שלו, וקו נייח ב-Calling.
- האם ה-SFU של Cloudflare יכול לענות ל-offer של Meta.
- בדיקת `calling` בהגדרות המספר (`GET <PHONE_NUMBER_ID>/settings`): לא הורצה (אין op קיים לכך, ולא הוספתי קוד במשימת מחקר).
- ספק אחר מ-Twilio, ועלות מימוש בפועל.

## מקורות
- [Cloud API Calling](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling)
- [Calling API Pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/pricing/)
- [User-initiated calls](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/user-initiated-calls)
- [Calling with SIP](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/sip)
- [Cloudflare Realtime](https://developers.cloudflare.com/realtime/), [SFU](https://developers.cloudflare.com/realtime/sfu/introduction/), [SFU pricing](https://developers.cloudflare.com/realtime/sfu/platform/pricing/)
- [Twilio voice pricing, Israel](https://www.twilio.com/en-us/voice/pricing/il), [ConversationRelay voices](https://www.twilio.com/docs/voice/conversationrelay/voice-configuration), [ConversationRelay pricing](https://twilio.com/en-us/products/conversational-ai/pricing)
- [Gemini Live API](https://aistudio.google.com/docs/live-api), [פורום Google על עברית ב-Live](https://discuss.ai.google.dev/t/gemini-live-3-8-feels-like-a-regression-for-hebrew/185811)
- מקומי: `functions/_wa.js`, `functions/api/routine-db.js` (`wa_check`), `project-files/ACCOUNT-INVENTORY.md`, `DECISIONS.md` (25/10/2026, 26/10/2026)

## 7. תוצאות הניסוי ב-Gemini Live (11/12/2026, אחרי המחקר)
מיכאל בשאלון: "בצע: ניסוי שיחה חיה (מומלץ)". הניסוי רץ בתוך השרת של Cloudflare (הפרוקסי של שיחת הענן לא מעביר websocket), עם אסימון זמני, מודל `gemini-3.8-live`.

| בדיקה | תוצאה |
|---|---|
| מחיר (תיעוד Google, pricing) | 0.005$ לדקת קלט קול, 0.018$ לדקת פלט קול. גם `gemini-4-live` באותו מחיר |
| עברית ברשימת השפות | כן, `he` |
| דיבור: 8 משפטים עם NCR, ISO 45001, ISO 14001, היתר, מחלקות | 8 מתוך 8 נאמרו נכון; קול ראשון אחרי 450 עד 830 מילישניות |
| שמיעה (הקול של סבב הדיבור), בלי מילון | 5 מתוך 8 הובנו נכון. טעויות: "חדרי עבודה" במקום "היתרי עבודה", "השבבים" במקום "השפכים", NCR נשמע "אנסיאר" |
| שמיעה, עם מילון מונחים בהוראות | 8 מתוך 8 (המודל חזר על המשפט נכון). התמלול הצדדי (`inputTranscription`) עדיין חלש: "הצעות עבודה", "עריזה" |
| שאלות מעובדות (8) | 8 מתוך 8 נכונות, "אין לי את זה בנתונים" על מספר העובדים, "את זה מבצעים בוואטסאפ עם בצע" על בקשה לשלוח מייל |

**מסקנה:** עובר, עם מילון מונחים בהוראות. **לא נבדק:** קול אמיתי של מיכאל, רעש מפעל, הד מהרמקול של הטלפון (ביטול הד של הדפדפן), חיבור סלולרי. אלה נבדקים רק בטלפון שלו.

