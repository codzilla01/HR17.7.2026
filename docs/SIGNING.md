# التوقيع الرقمي للمثبّت (Code Signing) 🔏

> بدون توقيع رقمي، تُظهر أنظمة Windows تحذير **Smart Watch / Unknown Publisher** (وتحذير Gatekeeper على macOS) أمام المشترين.
> هذا الملف يشرح إعداد المشروع **جاهزاً للتوقيع فور توفر الشهادة**.

---

## الملفات المُعدّة مسبقاً في المشروع

| العنصر | الحالة |
|---|---|
| إعدادات `electron-builder` في `package.json` | ✅ NSIS (Windows) + DMG/ZIP (macOS) + AppImage (Linux) |
| `build/entitlements.mac.plist` | ✅ صلاحيات macOS للتشغيل المقوّى (hardened runtime) |
| سكربتات البناء | ✅ `dist:win` / `dist:mac` / `dist:linux` |
| مجلد الإخراج | `release/` (مُضاف إلى `.gitignore`) |

---

## 1️⃣ توقيع Windows (الأولوية — مثبّت NSIS)

### احصل على شهادة
1. اشترِ شهادة **OV/EV Code Signing** من مزوّد معتمد (DigiCert, Sectigo, GlobalSign, SSL.com).
   - **EV**: لا يحتاج تراكم سمعة — يُوثَّق فوراً (مناسب للإطلاق السريع).
   - **OV**: أرخص لكن SmartScreen قد يستخدم سمعة التوزيع (أسبوعان–شهرين).
2. الشهادة تُسلَّم اليوم عادةً عبر **HSM سحابي / Key-at-Test** (متطلبات DigiCert/Sectigo منذ 2023) أو ملف `.pfx`.

### الإعداد (متغيرات بيئة — لا تُرفع للـ Git أبداً)
```bash
# الطريقة الموصى بها: ملف pfx مُعمّى
export CSC_LINK="/absolute/path/to/certificate.pfx"
export CSC_KEY_PASSWORD="كلمة_مرور_الشهادة"

# أو استخدام اسم_subject (إذا كانت الشهادة في مستودع Windows)
export CSC_NAME="Mohamed Elnil"
```

### البناء والتوقيع
```bash
npm run dist:win
```
سيقوم `electron-builder` تلقائياً بـ:
- بناء مثبّت NSIS في `release/`
- توقيع `HRMS Pro Setup.exe` + `app-64.7z` (الملف الداخلي) بـ `signtool`

### التحقق من التوقيع
```powershell
# PowerShell
Get-AuthenticodeSignature ".\release\HRMS Pro Setup.exe" | Format-List Status, SignerCertificate
```
```bash
# أو عبر signtool (من Windows SDK)
signtool verify /pa /v "release\HRMS Pro Setup.exe"
```
المتوقَّع: `Status: Valid` + اسم الناشر = اسم الشهادة.

---

## 2️⃣ توقيع macOS (شهادة مطوّر أبل + Notarization)

```bash
# 1) شهادة "Developer ID Application" من Apple Developer ($99/سنة)
#    تُصدَّر من Keychain Access بصيغة .p12

export CSC_LINK="/path/to/DeveloperID.p12"
export CSC_KEY_PASSWORD="p12_password"

# 2) Notarization (إلزامي لتجاوز Gatekeeper على macOS Catalina+)
export APPLE_ID="your@email.com"
export APPLE_APP_SPECIFIC_PASSWORD="xxxx-xxxx-xxxx-xxxx"
export APPLE_TEAM_ID="XXXXXXXXXX"

npm run dist:mac
```

النتيجة: `release/HRMS Pro-*.dmg` موقّع + **مُعلَّم (notarized)** — يفتح بلا تحذيرات.

---

## 3️⃣ التوقيع المستمر عبر CI (GitHub Actions)

```yaml
# .github/workflows/release.yml (مثال)
name: Release (signed)
on:
  push:
    tags: ['v*']
jobs:
  build:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci
      - run: npm test
      - run: npm run dist:win
        env:
          CSC_LINK: ${{ secrets.CSC_LINK }}            # pfx مُعمّى كـ Secret
          CSC_KEY_PASSWORD: ${{ secrets.CSC_KEY_PASSWORD }}
      - uses: actions/upload-artifact@v4
        with:
          name: installer-signed
          path: release/*.exe
```

> ⚠️ ضع الشهادة وكلمة مرورها في **Repository Secrets** فقط — لا تضعها أبداً في الكود.

---

## 4️⃣ سلسلة الثقة قبل البيع

- [ ] الشهادة باسم الشركة/الفرد المُصرِّح (تطابق publisherName في إعدادات البناء)
- [ ] `Get-AuthenticodeSignature` → `Valid`
- [ ] تجربة التثبيت على ونظيفة Windows جديدة (بلا تحذير SmartScreen بعد اكتساب السمعة)
- [ ] تجربة فتح التطبيق على macOS جديد بعد Notarization
- [ ] حفظ نسخة الشهادة في مدير كلمات مرور آمن + نسخة احتياطية للـ `.pfx`
- [ ] تحديث `version` في `package.json` قبل كل إصدار وربطه بـ Git Tag

---

## ملاحظات

- **لا توجد شهادة بعد؟** المشروع مُعدّ للتوقيع الآن — أضف فقط متغيرات البيئة أعلاه وشغّل `npm run dist:win`.
- التوقيع يُنفَّذ على جهاز البناء (CI أو جهازك) — **لا يمكن تنفيذه من بيئة لا تملك الشهادة**.
- إصدارات macOS الإضافية: `entitlements.mac.plist` يسمح بـ JIT وشبكة المطلوبة لتشغيل Electron المقوّى.
