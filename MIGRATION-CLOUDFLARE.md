# نقل استضافة Speed إلى Cloudflare Pages

الكود يبقى على GitHub. كل تعديل على الفرع `main` يمرّ أولاً باختبارات قواعد Firebase، وإذا نجحت يُنشر تلقائياً على Cloudflare Pages (`.github/workflows/cloudflare.yml`).
GitHub Pages يبقى يعمل كما هو حتى ننقل النطاق. قاعدة بيانات Firebase والحسابات والطلبات لا تتغير إطلاقاً (الموقع فقط هو الذي ينتقل).

خطة Cloudflare المجانية تكفي: عرض نطاق غير محدود، و500 عملية نشر في الشهر. لا يُفعَّل أي شيء مدفوع.

## الخطوة 1: حساب Cloudflare ومفتاح النشر (مرة واحدة)
1. أنشئ حساباً مجانياً على https://dash.cloudflare.com/sign-up
2. انسخ **Account ID**: يظهر في الصفحة الرئيسية لحسابك، يمين الشاشة.
3. أنشئ مفتاحاً: My Profile ← API Tokens ← Create Token ← Create Custom Token.
   - الاسم: `speed-deploy`
   - الصلاحية: Account ← **Cloudflare Pages** ← **Edit**
   - ثم Continue ← Create Token، وانسخ المفتاح (يظهر مرة واحدة فقط).
4. في GitHub: https://github.com/speedsweida/speed/settings/secrets/actions ← New repository secret:
   - `CLOUDFLARE_API_TOKEN` = المفتاح
   - `CLOUDFLARE_ACCOUNT_ID` = Account ID
5. شغّل النشر الأول: https://github.com/speedsweida/speed/actions/workflows/cloudflare.yml ← Run workflow.

النتيجة: نسخة تجريبية على **https://speedsweida.pages.dev**، والموقع الرسمي speedsweida.com لم يتغير.

## الخطوة 2: السماح لـ Firebase بالنسخة التجريبية
Firebase Console ← Authentication ← Settings ← Authorized domains ← Add domain ← `speedsweida.pages.dev`

## الخطوة 3: الاختبار قبل النقل
- Speed Go: https://speedsweida.pages.dev
- Speed Driver: https://speedsweida.pages.dev/?app=driver
- Speed Store: https://speedsweida.pages.dev/?app=store
- فحص السرعة من سوريا: **https://speedsweida.pages.dev/diag.html**، ونقارنه بـ https://speedsweida.com/diag.html

## الحالة في 11 كانون الأول 2026 مساءً (بعد نقل النطاق)
- ✅ النطاق speedsweida.com على Cloudflare (خوادم Cloudflare + DNSSEC مفعّل وصحيح). كل العناوين (الرئيسي، www، driver، store، fleet، pro، support) تُخدَم من Cloudflare Pages بنفس النسخة، بشهادات صالحة: 108 فحصاً ناجحاً من 108.
- ✅ البريد يبقى عند OVH ويعمل (MX، SPF، DKIM، DMARC).
- ⏳ ناقص: كلمة سر بريد خدمة الشحن (SMTP_PASS في speed-topup)، وحذف سجلّين قديمين من OVH (ftp و TXT «1|www…»). التفاصيل: docs/RAPPORT-HEBERGEMENT-2026-12-11.md

## الحالة في 11 كانون الأول 2026 صباحاً (قبل نقل النطاق، للأرشيف)
- ✅ Cloudflare Pages ينشر كل نسخة بعد نجاح الاختبارات: https://speedsweida.pages.dev و https://pro.speedsweida.com (نفس الملفات تماماً مثل GitHub Pages).
- ✅ كل التطبيقات (Go، Driver، Store، Fleet، Pro، الدعم، الإدارة) تعمل على Cloudflare، وFirebase وخدمات Cloudflare (speed-security، speed-topup) تقبل هذا العنوان.
- ⏳ **speedsweida.com و www وdriver وstore وfleet ما زالت على GitHub Pages**: النطاق ما زال عند OVH (dns17.ovh.net / ns17.ovh.net). نقل النطاق يحتاج خطوتين منك (أدناه)، لا أستطيع القيام بهما: لا وصول لي إلى حساب OVH ولا إلى لوحة Cloudflare.
- ⏳ support.speedsweida.com غير موجود بعد في DNS.
- ✅ لا يوجد DNSSEC على النطاق: تغيير الخوادم لا يحتاج تعطيله.
- فحص المقارنة متى شئت: Actions ← « Hébergement : comparer GitHub Pages et Cloudflare » ← Run workflow.

## الخطوة 4: نقل النطاق speedsweida.com (البريد OVH يبقى كما هو)
### 4-أ. في Cloudflare (لا شيء مدفوع)
1. https://dash.cloudflare.com ← **Add a domain** ← `speedsweida.com` ← الخطة **Free**.
2. Cloudflare يستورد السجلات. قارنها بهذا الجدول وأكمل الناقص. **كل سجلات البريد يجب أن تكون رمادية (DNS only)، ليست برتقالية**:

| الاسم | النوع | القيمة | الوضع |
|---|---|---|---|
| speedsweida.com | MX | 1 mx1.mail.ovh.net · 5 mx2.mail.ovh.net · 100 mx3.mail.ovh.net | DNS only |
| speedsweida.com | TXT | `v=spf1 include:mx.ovh.com -all` | — |
| ovhmo-selector-1._domainkey | CNAME | ovhmo-selector-1._domainkey.5241161.ne.dkim.mail.ovh.net | **DNS only** |
| ovhmo-selector-2._domainkey | CNAME | ovhmo-selector-2._domainkey.5241162.ne.dkim.mail.ovh.net | **DNS only** |
| mail | CNAME | ssl0.ovh.net | **DNS only** |
| autodiscover | CNAME | mailconfig.ovh.net | **DNS only** |
| autoconfig | CNAME | mailconfig.ovh.net | **DNS only** |
| _autodiscover._tcp | SRV | 0 0 443 mailconfig.ovh.net | — |
| _imaps._tcp | SRV | 0 0 993 ssl0.ovh.net | — |
| _submission._tcp | SRV | 0 0 465 ssl0.ovh.net | — |
| pro | CNAME | speedsweida.pages.dev | Proxied |

   وللموقع نفسه، **احذف** سجلات A التي تشير إلى GitHub (185.199.x.x) و CNAME www/driver/store/fleet → speedsweida.github.io، ثم:
3. Workers & Pages ← **speedsweida** ← Custom domains: الموجود `speedsweida.com`, `www.speedsweida.com`, `support.speedsweida.com` (في انتظار)، وأضف `driver.speedsweida.com`, `store.speedsweida.com`, `fleet.speedsweida.com`. Cloudflare ينشئ سجلات DNS الخاصة بها بنفسه.

### 4-ب. عند OVH (مرة واحدة)
4. OVH ← Domaines ← speedsweida.com ← **Serveurs DNS** ← Modifier ← ضع الخادمَين اللذين أعطاك إياهما Cloudflare مكان dns17.ovh.net و ns17.ovh.net.
   ⚠️ لا تغيّر شيئاً في « Zone DNS » عند OVH ولا في خدمة البريد: البريد يبقى عند OVH.
5. انتظر حتى يصبح النطاق **Active** في Cloudflare (من دقائق إلى 24 ساعة). خلال الانتظار يبقى الموقع يعمل (GitHub أو Cloudflare، النسختان متطابقتان).
6. أخبرني: أشغّل الفحص الكامل (DNS، الشهادات، البريد، كل التطبيقات، Firebase، الإشعارات، Speed Connect) وأرسل لك التقرير.

### الرجوع عند أي مشكلة (بدون فقدان أي بيانات)
- **سريع (دقائق):** في Cloudflare ← DNS، أرجع `speedsweida.com` إلى سجلات A الأربعة لـ GitHub (185.199.108.153 / 109 / 110 / 111) و`www` إلى CNAME speedsweida.github.io، بوضع DNS only. GitHub Pages يبقى يُنشر مع كل تحديث، وشهادته صالحة حتى 7 آذار 2027.
- **كامل:** عند OVH أرجع خوادم DNS إلى dns17.ovh.net و ns17.ovh.net (زون OVH لم تتغير).
- **نسخة سابقة من الموقع:** Actions ← « Revenir à une version précédente » (ينشر على الاستضافتين).
- قاعدة Firebase والحسابات والطلبات والأرصدة لا تتأثر أبداً بنقل الاستضافة.

### بعد أسبوعين بدون مشاكل فقط
- يمكن إيقاف GitHub Pages (Settings ← Pages). أنصح بإبقائه نسخة احتياطية مجانية: لا يكلف شيئاً.

التطبيقات (APK) تفتح `https://speedsweida.com`، فهي تنتقل تلقائياً بدون أي تحديث للتطبيق.
