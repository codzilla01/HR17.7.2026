// scripts/db-push.js — تطبيق مخطط قاعدة البيانات (بديل prisma db push يعمل دون إنترنت)
// التشغيل: npm run db:push
const prisma = require('../src/database/client');

(async () => {
    try {
        await prisma.$initialize();
        console.log('✅ تطبيق المخطط اكتمل — قاعدة البيانات جاهزة في:', prisma.$path);
        console.log('   (الجداول: Employee, Attendance, Leave, Performance, Request, Notification, Training, Asset, Setting, License, ActivationLog)');
    } catch (e) {
        console.error('❌ فشل تطبيق المخطط:', e);
        process.exit(1);
    }
})();
