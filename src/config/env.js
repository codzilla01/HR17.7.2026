// src/config/env.js
// تحميل متغيرات البيئة من ملف .env + تحديد مساره بشكل آمن في التطوير والتعبئة
const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * مسار ملف البيئة:
 * - داخل Electron المُجمَّع: مجلد بيانات التطبيق (قابل للكتابة)
 * - خارج ذلك (تطوير/اختبارات): جذر المشروع
 */
function resolveEnvPath() {
    // مسار مخصص (اختبارات/نشر مخصص) — يتجاوز كل الافتراضات
    if (process.env.HRMS_ENV_PATH) return process.env.HRMS_ENV_PATH;
    try {
        if (process.versions.electron) {
            const { app } = require('electron');
            if (app && app.isPackaged && typeof app.getPath === 'function') {
                return path.join(app.getPath('userData'), '.env');
            }
        }
    } catch { /* يعمل خارج Electron */ }
    // جذر المشروع (أعلى من src/ بمستويين)
    return path.join(__dirname, '../../.env');
}

/**
 * قراءة ملف .env إلى process.env (بدون Override لما هو معرَّف أصلاً).
 * الترتيب: متغيرات البيئة الحالية ← ملف .env
 */
function loadEnv(envPath = resolveEnvPath()) {
    try {
        if (!fs.existsSync(envPath)) return { path: envPath, loaded: 0 };
        const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
        let loaded = 0;
        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) continue;
            const eq = trimmed.indexOf('=');
            if (eq <= 0) continue;
            const key = trimmed.slice(0, eq).trim();
            let value = trimmed.slice(eq + 1).trim();
            // إزالة علامات الاقتباس المزدوجة
            if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
                value = value.slice(1, -1);
            }
            if (!(key in process.env)) {
                process.env[key] = value;
                loaded++;
            }
        }
        return { path: envPath, loaded };
    } catch (e) {
        console.error('env load error:', e.message);
        return { path: envPath, loaded: 0 };
    }
}

/**
 * كتابة مفتاح في ملف .env بشكل ذرّي (tmp + rename) — يمنع تضارب الكتابة
 * عند تشغيل متزامن متعدد.
 */
function writeEnvKey(key, value, envPath = resolveEnvPath()) {
    try {
        const dir = path.dirname(envPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        // دمج مع المفاتيح الحالية — لا يُمسح ملف .env أبداً
        let content = '';
        if (fs.existsSync(envPath)) content = fs.readFileSync(envPath, 'utf8');
        const lines = content.split(/\r?\n/).filter((l) => l.trim() !== '');
        const prefix = key + '=';
        const next = lines.filter((l) => !l.startsWith(prefix));
        next.push(`${key}=${value}`);

        const tmp = `${envPath}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, next.join('\n') + '\n', { mode: 0o600 });
        fs.renameSync(tmp, envPath); // ذرّي على POSIX/Windows
        return true;
    } catch (e) {
        console.error('env write error:', e.message);
        return false;
    }
}

/**
 * وضع المطور — اللوحات الحساسة (إدارة التراخيص والاشتراكات) لا تظهر إلا به.
 * يُفعَّل بوضع HRMS_DEV_MODE=1 في ملف .env أو متغيرات بيئة النظام
 * (جهاز المطور فقط — لا يُفعَّل في نسخ العملاء).
 */
function isDevMode() {
    return String(process.env.HRMS_DEV_MODE || '').trim() === '1';
}

module.exports = { loadEnv, resolveEnvPath, writeEnvKey, isDevMode };
