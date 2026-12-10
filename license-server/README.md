# 🛡️ خادم التراخيص — HRMS Pro (License Server)

خادم مستقل للتحقق من تراخيص التطبيق عن بُعد — **التفعيل مرتبط بالجهاز** + **توثيقات مُوقَّعة رقمياً (ECDSA P-256)** لا يمكن تزويرها حتى لو عُدِّلت قاعدة البيانات المحلية.

> ✅ بدون أي إطار عمل خارجي — `node:http` + `sql.js` فقط.
> 📦 التشغيل: `node server.js` — لا يحتاج أكثر من ذلك.

---

## 🚀 التشغيل السريع (إنتاج)

```bash
cd license-server

# 1) التبعية الوحيدة
npm install --production

# 2) توليد المفاتيح (مرة واحدة)
node genkeys.js
#    → data/private.pem   (خاص — للخادم فقط، لا يُرفع لأي مستودع!)
#    → data/public.pem    (عام — يُنسخ إلى التطبيق)
#    → data/admin_key.txt (مفتاح واجهات الإدارة)

# 3) التشغيل
PORT=4000 node server.js
```

الاختبار السريع:
```bash
curl http://localhost:4000/api/v1/health
```

---

## 🔗 ربط التطبيق بالخادم (الجانب الآخر)

1. افتح `src/config/licenseConfig.js` في التطبيق والصق **المفتاح العام** (`data/public.pem`) في `PUBLIC_KEY`.
2. أعد بناء التطبيق (`npm start` للتجربة / `npm run dist:win` للإصدار).
3. داخل التطبيق: **الاشتراكات → 🚀 تفعيل / ترقية عبر بوابة الاشتراك** → أدخل عنوان الخادم + مفتاح الترخيص → **تفعيل على هذا الجهاز**.

> ⚠️ لا تُخزَّن المفاتيح في Git — `license-server/.gitignore` يستثني `data/` و`*.pem` تلقائياً.

---

## 📡 نقاط النهاية (API v1)

| المسار | الطريقة | الوصف |
|---|---|---|
| `/api/v1/health` | GET | حالة الخادم + المفتاح العام |
| `/api/v1/activate` | POST | تفعيل الترخيص على جهاز `{licenseKey, pcId, appVersion}` |
| `/api/v1/verify` | POST | تحقق دوري يجدد فترة السماح `{licenseKey, pcId}` |
| `/api/v1/deactivate` | POST | إلغاء تفعيل جهاز `{licenseKey, pcId}` |
| `/api/v1/admin/licenses` | GET | قائمة التراخيص (Bearer) |
| `/api/v1/admin/licenses` | POST | إنشاء ترخيص `{licenseKey?, plan, days, seats, email, status}` |
| `/api/v1/admin/licenses/:key` | PATCH | تعديل: `{status, extendDays, seats, resetDevices}` |
| `/api/v1/admin/log` | GET | سجل النشاط (Bearer) |

**ملاحظات التصميم:**
- `days = 0` → ترخيص بدون انتهاء.
- `status: 'pending'` → يتحول `active` تلقائياً عند أول تفعيل.
- `seats` → أقصى عدد أجهزة مفعّلة بالتوازي (إعادة تفعيل نفس الجهاز لا تُحسب).
- كل رفض يُسجَّل في السجل (`activate_denied` / `verify_denied`).
- حماية معدل الطلبات: 30 تفعيلاً/دقيقة لكل IP.

---

## 🔐 كيف يعمل الحماية؟

```
التطبيق ── activate(pcId, key) ──▶ الخادم
                                    │ يتحقق: المفتاح موجود؟ نشط؟ غير منتهي؟
                                    │          مقعد متاح؟ الجهاز مرتبط؟
                                    ▼
                              يوقّع توثيقاً ECDSA:
                              {مفتاح, جهاز, حالة, انتهاء, سماح}
                                    │
التطبيق ◀── proof (مُوقَّع) ────────┘
   │ يتحقق بالمفتاح العام المدمج ← لا يمكن التزوير
   │ يخزنه محلياً
   │ يعمل دون إنترنت حتى نهاية فترة السماح (7 أيام)
   │ عند أول اتصال: /verify يجدد التوثيق والفترة
```

**ماذا يمنع هذا التصميم؟**
| المحاولة | النتيجة |
|---|---|
| نسخ الترخيص لجهاز آخر | ❌ التوثيق مرتبط بـ pcId — التحقق يرفضه |
| تعديل قاعدة البيانات المحلية | ❌ التوثيق مُوقَّع — أي تعديل يُبطله |
| استبدال المفتاح العام في التطبيق | ❌ المفتاح مدمج في الحزمة (وليس في DB) |
| العمل الدائم دون إنترنت | ❌ فترة السماح 7 أيام ثم يتطلب اتصالاً واحداً |
| تخمين المفاتيح | ❌ حماية معدل الطلبات + مفاتيح 120-bit عشوائية |

---

## ⚙️ متغيرات البيئة

| المتغير | الافتراضي | الوصف |
|---|---|---|
| `PORT` | 4000 | منفذ الخادم |
| `DATA_DIR` | ./data | مجلد قاعدة البيانات والمفاتيح |
| `SIGNING_KEY_FILE` | data/private.pem | مسار المفتاح الخاص |
| `ADMIN_API_KEY` | (يُولَّد تلقائياً) | مفتاح واجهات `/admin` |
| `GRACE_DAYS` | 7 | فترة العمل دون إنترنت |

---

## 🌐 النشر على خادم حقيقي (VPS)

### أ) مباشر (أي خدمة Node.js — DigitalOcean / Hetzner / Contabo)
```bash
# خلف reverse proxy مع HTTPS (إلزامي) — مثال Caddy:
# licenses.yourcompany.com {
#     reverse_proxy localhost:4000
# }
```

### ب) Docker
```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --production
COPY . .
EXPOSE 4000
CMD ["node", "server.js"]
```
```bash
docker build -t hrms-license-server .
docker run -d -p 4000:4000 -v ./data:/app/data hrms-license-server
```

> ⚠️ **HTTPS إجباري** في الإنتاج — التطبيق يرفض `http://` عدا `localhost` (حماية من اعتراض الترخيص).

---

## 🧪 إدارة التراخيص (أمثلة)

```bash
SERVER=https://licenses.yourcompany.com
KEY=$(cat data/admin_key.txt)

# إنشاء ترخيص سنة واحدة / جهازين
curl -X POST $SERVER/api/v1/admin/licenses \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"plan":"professional","days":365,"seats":2,"email":"buyer@corp.com"}'

# إيقاف ترخيص (عميل أخلّ بالشروط)
curl -X PATCH $SERVER/api/v1/admin/licenses/HRMS-XXXX-XXXX-XXXX-XXXX \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"status":"suspended"}'

# تمديد 90 يوماً
curl -X PATCH $SERVER/api/v1/admin/licenses/HRMS-XXXX-XXXX-XXXX-XXXX \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"extendDays":90}'

# إعادة ضبط الأجهزة (ترحيل المشتري لجهاز جديد)
curl -X PATCH $SERVER/api/v1/admin/licenses/HRMS-XXXX-XXXX-XXXX-XXXX \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"resetDevices":true}'
```

---

## 📋 قائمة تحقق ما قبل البيع

- [ ] `node genkeys.js` — المفاتيح مولَّدة والمفتاح العام مُدمج في التطبيق
- [ ] الخادم يعمل خلف **HTTPS** على نطاق حقيقي
- [ ] `admin_key.txt` محفوظ في مدير كلمات مرور (وليس في Git)
- [ ] اختبار التفعيل من جهاز العميل الفعلي
- [ ] اختبار الإيقاف: `status: suspended` → التطبيق يرفض خلال دقائق
- [ ] نسخ احتياطي دوري لـ `data/licenses.db`
