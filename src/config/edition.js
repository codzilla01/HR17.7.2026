/**
 * 📦 إصدارات المنتج (Editions) — HRMS Pro
 * ---------------------------------------------------------------
 * ثلاث نسخ منفصلة تُبنى من نفس القاعدة:
 *   developer — نسخة المطور: كل الأدوات + لوحة الاشتراكات والتراخيص
 *   admin     — نسخة المسؤول: نظام HR كامل + بوابة الترخيص (بلا أدوات مطور)
 *   employee  — نسخة الموظف: بوابة الخدمة الذاتية (Portal) فقط
 *
 * يُضبط عبر HRMS_EDITION في ملف .env (النسخ المبنية تضبطه مسبقاً).
 * الافتراضي 'developer' (المستودع الكامل).
 */
const EDITIONS = ['developer', 'admin', 'employee'];

function getEdition() {
    // تحميل كسول لملف البيئة (أدوات مستقلة/سكربتات قد تعمل قبل التحميل المبكر)
    if (!process.env.HRMS_EDITION) {
        try { require('./env').loadEnv(); } catch { /* تجاهل */ }
    }
    const raw = String(process.env.HRMS_EDITION || 'developer').trim().toLowerCase();
    return EDITIONS.includes(raw) ? raw : 'developer';
}

function isDeveloperEdition() {
    return getEdition() === 'developer';
}

/** صفحة الدخول الرئيسية لكل نسخة */
function getEntryHtml() {
    return getEdition() === 'employee' ? 'Portal.html' : 'index.html';
}

module.exports = { getEdition, isDeveloperEdition, getEntryHtml, EDITIONS };
