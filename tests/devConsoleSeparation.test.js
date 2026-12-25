// tests/devConsoleSeparation.test.js
// 🔒 اختبار الفصل الأمني: لوحة الاشتراكات والتفعيل أداة مستقلة خارج نظام العميل
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

describe('🔒 فصل لوحة الاشتراكات عن نظام العميل', () => {
    test('نظام العميل (index.html) خالٍ تماماً من كود اللوحة', () => {
        const forbidden = [
            'page-subscriptions',   // قسم اللوحة
            'btnDevPanel',          // زر المطور
            'openDevPanel',         // فتح اللوحة/الكود
            'applyDevMode',         // تفعيل وضع المطور بالواجهة
            'subsState',            // حالة اللوحة
            'loadSubscriptions',    // تحميل بيانات اللوحة
            'buildCustomers',       // متابعة العملاء
            'renderLicenses',       // جدول التراخيص
            'openLicenseModal',     // إنشاء ترخيص
            'openLicenseGateway',   // بوابة الاشتراكات القديمة
        ];
        for (const token of forbidden) {
            expect(indexHtml.includes(token)).toBe(false);
        }
    });

    test('نظام العميل يحتفظ بالتفعيل الأدنى للعميل (بوابة الإقلاع + تفعيل المنتج)', () => {
        for (const token of ['enforceLicenseGate', 'showLicenseGate', 'openLicenseServer', 'doRemoteActivate', 'doRemoteVerify']) {
            expect(indexHtml.includes(token)).toBe(true);
        }
        // لا يوجد أي أثر لوضع المطور في الواجهة
        expect(indexHtml.includes('__devMode')).toBe(false);
    });

    test('src/main/index.js (نظام العميل) لا يسجّل قنوات إدارة الاشتراكات', () => {
        const src = fs.readFileSync(path.join(ROOT, 'src', 'main', 'index.js'), 'utf8');
        expect(src.includes('setupRemoteLicenseHandlers')).toBe(true);
        expect(src.includes('setupSubscriptionHandlers')).toBe(false); // الإدارة الكاملة لأداة المطور فقط
        expect(src.includes('includeDevTools: false')).toBe(true);     // بلا قنوات كود المطور
    });

    test('أداة المطور المستقلة موجودة وكاملة (dev-console/)', () => {
        const dir = path.join(ROOT, 'dev-console');
        expect(fs.existsSync(path.join(dir, 'DevConsole.html'))).toBe(true);
        expect(fs.existsSync(path.join(dir, 'main.js'))).toBe(true);

        const consoleHtml = fs.readFileSync(path.join(dir, 'DevConsole.html'), 'utf8');
        for (const token of ['devLockScreen', 'bootConsole', 'subsStats', 'plansTable', 'licensesTable', 'buildCustomers', 'customersPanel', 'rcActivate']) {
            expect(consoleHtml.includes(token)).toBe(true);
        }
        const consoleMain = fs.readFileSync(path.join(dir, 'main.js'), 'utf8');
        expect(consoleMain.includes('setupSubscriptionHandlers')).toBe(true);
        expect(consoleMain.includes('includeDevTools: true')).toBe(true);
    });

    test('أداة المطور مستثناة من مثبّتات العملاء (electron-builder files)', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
        const files = (pkg.build && pkg.build.files) || [];
        expect(files.some((f) => f.includes('dev-console'))).toBe(false);
        // وسكربت تشغيل الأداة موجود للمطور
        expect(pkg.scripts['dev-console']).toBe('electron dev-console/main.js');
    });

    test('build-editions: نسخة المطور تحمل الأداة ونسخ العملاء لا تحملها', () => {
        const src = fs.readFileSync(path.join(ROOT, 'scripts', 'build-editions.js'), 'utf8');
        expect(src.includes('includeDevConsole: true')).toBe(true);
        expect(src.includes('if (ed.includeDevConsole) copy(\'dev-console\', dir)')).toBe(true);
        expect(src.includes('3-OPEN-DEV-CONSOLE.bat')).toBe(true);
        // نسختا admin وemployee بدون includeDevConsole
        const adminBlock = src.slice(src.indexOf("id: 'admin'"), src.indexOf("id: 'employee'"));
        const employeeBlock = src.slice(src.indexOf("id: 'employee'"));
        expect(adminBlock.includes('includeDevConsole')).toBe(false);
        expect(employeeBlock.includes('includeDevConsole: true')).toBe(false);
    });
});
