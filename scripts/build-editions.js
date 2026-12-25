#!/usr/bin/env node
/**
 * 📦 بناء النسخ الثلاث الجاهزة للعمل (مسؤول / موظف / مطور)
 * ---------------------------------------------------------------
 * الاستخدام:  node scripts/build-editions.js
 * الناتج:
 *   editions/HRMS-Admin-v1.0/      + editions/HRMS-Admin-v1.0.zip
 *   editions/HRMS-Employee-v1.0/   + editions/HRMS-Employee-v1.0.zip
 *   editions/HRMS-Developer-v1.0/  + editions/HRMS-Developer-v1.0.zip
 *
 * كل نسخة كاملة وجاهزة:
 *   فوراً:      افتح صفحة الدخول في المتصفح (بدون تثبيت)
 *   مكتبي:      2-RUN-DESKTOP.bat (يتطلب Node.js 18+ ثم npm install مرة واحدة)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'editions');
const VERSION = '1.0';

const EDITIONS = [
    {
        id: 'developer', folder: `HRMS-Developer-v${VERSION}`, npmName: 'hrms-developer',
        title: 'نسخة المطور', tagline: 'النظام الكامل + أداة المطور المستقلة + خادم التراخيص',
        entry: 'index.html', includeIndex: true, includePortal: true,
        includeLicenseServer: true, includeDocs: true, includeDevConsole: true,
        env: 'HRMS_EDITION=developer\nHRMS_DEV_MODE=1\n',
    },
    {
        id: 'admin', folder: `HRMS-Admin-v${VERSION}`, npmName: 'hrms-admin',
        title: 'نسخة المسؤول', tagline: 'نظام الموارد البشرية الكامل + بوابة تفعيل المنتج',
        entry: 'index.html', includeIndex: true, includePortal: true,
        includeLicenseServer: false, includeDocs: false,
        env: 'HRMS_EDITION=admin\n',
    },
    {
        id: 'employee', folder: `HRMS-Employee-v${VERSION}`, npmName: 'hrms-employee',
        title: 'نسخة الموظف', tagline: 'بوابة الخدمة الذاتية للموظف (حضور/إجازات/طلبات/رواتب)',
        entry: 'Portal.html', includeIndex: false, includePortal: true,
        includeLicenseServer: false, includeDocs: false,
        env: 'HRMS_EDITION=employee\n',
    },
];

// ============================ أدوات ============================
function copy(srcRel, destDir, destName = path.basename(srcRel)) {
    const src = path.join(ROOT, srcRel);
    if (!fs.existsSync(src)) return;
    fs.cpSync(src, path.join(destDir, destName), { recursive: true });
}

function readmeFor(ed) {
    const desktopBtn = '2-RUN-DESKTOP.bat';
    const browserBtn = '1-OPEN-IN-BROWSER.bat';
    const common = `
## 🚀 التشغيل السريع

### فوراً (بدون تثبيت) — وضع المتصفح
انقر مرتين على \`${browserBtn}\` (أو افتح \`${ed.entry}\` مباشرة في المتصفح).
> يعمل فوراً ببيانات تجريبية — مثالي للتجربة والعرض.

### النسخة المكتبية الكاملة (قاعدة بيانات + تقارير Excel/PDF)
**المتطلب الوحيد:** [Node.js 18+](https://nodejs.org)
انقر مرتين على \`${desktopBtn}\` (يُثبّت المتطلبات مرة واحدة ثم يشغّل التطبيق).

---

## 🔑 بيانات الدخول الجاهزة (بيانات تجريبية)

| الحساب | اسم المستخدم / الكود | كلمة المرور |
|---|---|---|
| المسؤول | \`admin\` | \`admin123\` |
| موظف (مثال) | \`EMP-001\` | \`123456\` |

> 🔐 **مهم:** أول تسجيل دخول يجبرك على تغيير اسم المستخدم وكلمة المرور (سياسة أمان: 8 أحرف + حرف + رقم).

### إعادة تهيئة البيانات التجريبية
\`\`\`bash
npm run seed
\`\`\`
`;

    if (ed.id === 'developer') {
        return `# 👨‍💻 ${ed.title} — HRMS Pro

> ${ed.tagline}

هذه النسخة **كاملة** وتشمل كل شيء + أداة المطور المستقلة.
${common}
---

## 🛠️ أدوات المطور في هذه النسخة

| الأداة | أين |
|---|---|
| **👨‍💻 أداة المطور المستقلة** | \`3-OPEN-DEV-CONSOLE.bat\` (أو \`npm run dev-console\`) — لوحة الاشتراكات والتفعيل + متابعة العملاء، **كتطبيق منفصل تماماً عن نظام العميل** |
| **🔐 تفعيل المنتج** | الإعدادات ← تفعيل المنتج / التحقق من الترخيص (تفعيل عن بُعد للعميل) |
| **🛡️ خادم التراخيص** | مجلد \`license-server/\` — \`node genkeys.js\` ثم \`node server.js\` |
| **📖 التوثيق** | مجلد \`docs/\` (التوقيع الرقمي + الترخيص) |

> 🔒 **الفصل الأمني:** لوحة الاشتراكات والتفعيل **غير موجودة إطلاقاً** داخل نظام العميل
> (لا واجهة ولا قنوات IPC) — تعمل من أداة المطور المستقلة فقط، ولا تُضمَّن في نسخ العملاء.

وضع المطور **مفعّل مسبقاً** في هذه النسخة (\`HRMS_DEV_MODE=1\` في \`.env\`).
تطلب أداة المطور كود المطور عند الفتح (يُنشأ أول مرة — 6 أحرف على الأقل — ويُحفظ مشفراً).

## 📁 المحتويات
- \`index.html\` — تطبيق الإدارة الكامل + \`Portal.html\` — بوابة الموظف (بلا لوحة اشتراكات)
- \`dev-console/\` — **أداة المطور المستقلة** (الاشتراكات + التفعيل + متابعة العملاء)
- \`license-server/\` — خادم التحقق من التراخيص (جاهز للنشر)
- \`src/\` + \`prisma/\` — الواجهة الخلفية وقاعدة البيانات
- \`.env\` — إعدادات النسخة (يُولَّد فيه سر JWT تلقائياً أول تشغيل)
`;
    }
    if (ed.id === 'admin') {
        return `# 🧑‍💼 ${ed.title} — HRMS Pro

> ${ed.tagline}

نظام الموارد البشرية الكامل لإدارة الشركة — **بدون أي أدوات مطور**.
${common}
---

## 📋 ما تتضمنه النسخة
- الموظفون، الحضور، الرواتب، الإجازات، الطلبات، التقييمات، التدريب، الأصول
- التقارير المتقدمة (Excel / PDF) + مساعد Mr.HR الذكي
- **🔐 تفعيل المنتج** (الإعدادات) — لتفعيل ترخيصك عبر خادم التراخيص الآمن
- بوابة الموظف (\`Portal.html\`) لتجربة واجهة الموظفين

> ⚠️ هذه النسخة **لا تحتوي** على لوحة الاشتراكات أو أدوات المطور إطلاقاً —
> لوحة الاشتراكات والتفعيل أداة منفصلة (dev-console) يملكها المورّد خارج هذا النظام،
> وحتى لو نُسخت ملفاتها هنا فلن تعمل (حماية من 3 طبقات: نسخة المطور + كود المطور + قنوات IPC غير مسجلة).

## 🛡️ التفعيل
بعد التسليم: الإعدادات ← **🔐 تفعيل المنتج** ← أدخل مفتاح الترخيص + عنوان خادم التراخيص.
التطبيق يعمل دون إنترنت لمدة 7 أيام بين كل تحقق وآخر.
`;
    }
    return `# 👷 ${ed.title} — HRMS Pro

> ${ed.tagline}

بوابة الخدمة الذاتية للموظف — تبدأ تلقائياً عند التشغيل.
${common}
---

## 📋 ما يستطيعه الموظف
- 📊 لوحة شخصية (حضور/إجازات/رواتب)
- 🙏 طلب إجازة + متابعة الطلب
- 📥 الطلبات العامة + التنبيهات
- 👤 الملف الشخصي + **تغيير بيانات الدخول إجبارياً أول مرة**

> ⚠️ هذه النسخة **للموظفين فقط** — لا تحتوي على إدارة النظام أو أدوات المطور.
`;
}

function launcherScripts(ed) {
    const browser = `@echo off\r\nchcp 65001 >nul\r\necho ==========================================\r\necho   ${ed.title} - HRMS Pro (Browser)\r\necho ==========================================\r\nstart "" "${ed.entry}"\r\n`;
    const desktop = `@echo off\r\nchcp 65001 >nul\r\necho ==========================================\r\necho   ${ed.title} - HRMS Pro (Desktop)\r\necho ==========================================\r\nwhere node >nul 2>nul\r\nif errorlevel 1 (\r\n  echo [!] Node.js not found. Install Node.js 18+ from https://nodejs.org\r\n  pause\r\n  exit /b 1\r\n)\r\necho [*] Installing dependencies (first run only)...\r\ncall npm install --no-audit --no-fund\r\necho [*] Starting...\r\ncall npm start\r\npause\r\n`;
    const sh = `#!/bin/sh\n# ${ed.title} - HRMS Pro\ncd "$(dirname "$0")"\nif command -v node >/dev/null 2>&1; then\n  npm install --no-audit --no-fund && npm start\nelse\n  echo "[!] Node.js not found — open ${ed.entry} in a browser instead"\nfi\n`;
    // 👨‍💻 مشغّل أداة المطور المستقلة (نسخة المطور فقط)
    const devConsole = `@echo off\r\nchcp 65001 >nul\r\necho ==========================================\r\necho   Developer Console - HRMS Pro\r\necho   (Subscriptions / Activation / Customers)\r\necho ==========================================\r\nwhere node >nul 2>nul\r\nif errorlevel 1 (\r\n  echo [!] Node.js not found. Install Node.js 18+ from https://nodejs.org\r\n  pause\r\n  exit /b 1\r\n)\r\necho [*] Installing dependencies (first run only)...\r\ncall npm install --no-audit --no-fund\r\necho [*] Starting Developer Console...\r\ncall npm run dev-console\r\npause\r\n`;
    return { browser, desktop, sh, devConsole };
}

// ============================ البناء ============================
console.log('📦 بناء نسخ HRMS Pro الثلاث...\n');

// قاعدة بيانات نظيفة (بيانات تجريبية جاهزة)
console.log('🌱 تهيئة قاعدة البيانات التجريبية...');
try {
    execSync('node scripts/seed.js', { cwd: ROOT, stdio: 'pipe' });
    console.log('   ✅ البيانات جاهزة');
} catch (e) {
    console.error('   ⚠️ فشلت التهيئة — سأكمل بالقاعدة الحالية');
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const ed of EDITIONS) {
    const dir = path.join(OUT, ed.folder);
    fs.mkdirSync(dir, { recursive: true });

    // النواة المشتركة
    copy('src', dir);
    copy('prisma', dir);
    copy('scripts', dir);
    copy('preload.js', dir);
    copy('main.js', dir);

    // صفحات النسخة
    if (ed.includeIndex) copy('index.html', dir);
    if (ed.includePortal) copy('Portal.html', dir);
    if (ed.includeLicenseServer) copy('license-server', dir);
    if (ed.includeDocs) copy('docs', dir);
    // 👨‍💻 أداة المطور المستقلة — نسخة المطور فقط (مستثناة تماماً من نسخ العملاء)
    if (ed.includeDevConsole) copy('dev-console', dir);

    // package.json باسم النسخة
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    pkg.name = ed.npmName;
    pkg.description = `${ed.title} — ${ed.tagline}`;
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg, null, 2));

    // .env جاهز (سر JWT يُولَّد تلقائياً أول تشغيل)
    fs.writeFileSync(path.join(dir, '.env'), ed.env, { mode: 0o600 });

    // التشغيل السريع
    const l = launcherScripts(ed);
    fs.writeFileSync(path.join(dir, '1-OPEN-IN-BROWSER.bat'), l.browser);
    fs.writeFileSync(path.join(dir, '2-RUN-DESKTOP.bat'), l.desktop);
    fs.writeFileSync(path.join(dir, 'run.sh'), l.sh, { mode: 0o755 });
    // 👨‍💻 مشغّل أداة المطور المستقلة — نسخة المطور فقط
    if (ed.includeDevConsole) {
        fs.writeFileSync(path.join(dir, '3-OPEN-DEV-CONSOLE.bat'), l.devConsole);
    }

    // README النسخة
    fs.writeFileSync(path.join(dir, 'README.md'), readmeFor(ed), 'utf8');

    // .gitignore (نظافة عند التوزيع)
    fs.writeFileSync(path.join(dir, '.gitignore'), 'node_modules/\nrelease/\nexports/\n.env\n');

    // حماية ملف البيئة على أنظمة POSIX
    try { fs.chmodSync(path.join(dir, '.env'), 0o600); } catch { /* Windows */ }

    // الضغط
    const zipName = `${ed.folder}.zip`;
    execSync(`cd "${OUT}" && zip -qr "${zipName}" "${ed.folder}"`, { stdio: 'pipe' });
    const size = (fs.statSync(path.join(OUT, zipName)).size / 1024).toFixed(0);
    console.log(`   ✅ ${ed.title}: ${ed.folder}.zip (${size} KB)`);
}

console.log('\n🎉 اكتمل البناء — المجلدات والملفات المضغوطة في: editions/');
for (const ed of EDITIONS) {
    console.log(`   📦 ${ed.folder}.zip — ${ed.tagline}`);
}
