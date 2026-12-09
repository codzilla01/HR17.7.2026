// main.js — نقطة الدخول التوافقية (Backward Compatible)
// تُوحّد التشغيل مع العملية الرئيسية الموحدة التي تسجّل جميع قنوات IPC
// (رأتها package.json → src/main/index.js) — فلا تعارض بين النسختين.
require('./src/main/index.js');
