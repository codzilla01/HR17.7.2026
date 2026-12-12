// scripts/seed.js — تهيئة قاعدة البيانات بالبيانات الأولية (موظفون، إجازات، أداء، ...)
// التشغيل: npm run seed
const prisma = require('../src/database/client');

const employees = [
    { code: 'EMP-001', username: 'EMP-001', mustChangeCredentials: true, name: 'أحمد محمد', dept: 'تقنية المعلومات', position: 'مدير تقنية المعلومات',
      joinDate: '2020-03-15', phone: '0501111111', email: 'ahmed@company.com', baseSalary: 22000, allowances: 3500, leaveBalance: 30, usedLeaves: 5, status: 'نشط' },
    { code: 'EMP-002', username: 'EMP-002', mustChangeCredentials: true, name: 'سارة عبدالله', dept: 'الموارد البشرية', position: 'مديرة الموارد البشرية',
      joinDate: '2019-07-01', phone: '0502222222', email: 'sara@company.com', baseSalary: 18000, allowances: 2500, leaveBalance: 30, usedLeaves: 8, status: 'نشط' },
    { code: 'EMP-003', username: 'EMP-003', mustChangeCredentials: true, name: 'خالد العتيبي', dept: 'تقنية المعلومات', position: 'مطور أول',
      joinDate: '2021-01-10', phone: '0503333333', email: 'khaled@company.com', baseSalary: 16000, allowances: 2000, leaveBalance: 25, usedLeaves: 3, status: 'نشط' },
    { code: 'EMP-004', username: 'EMP-004', mustChangeCredentials: true, name: 'نورة القحطاني', dept: 'المالية', position: 'مديرة مالية',
      joinDate: '2018-11-20', phone: '0504444444', email: 'noura@company.com', baseSalary: 20000, allowances: 3000, leaveBalance: 28, usedLeaves: 10, status: 'نشط' },
    { code: 'EMP-005', username: 'EMP-005', mustChangeCredentials: true, name: 'فيصل الحربي', dept: 'التسويق', position: 'أخصائي تسويق',
      joinDate: '2022-05-15', phone: '0505555555', email: 'faisal@company.com', baseSalary: 12000, allowances: 1500, leaveBalance: 22, usedLeaves: 2, status: 'نشط' },
    { code: 'EMP-006', username: 'EMP-006', mustChangeCredentials: true, name: 'منى الشمري', dept: 'الموارد البشرية', position: 'أخصائية توظيف',
      joinDate: '2023-02-01', phone: '0506666666', email: 'mona@company.com', baseSalary: 11000, allowances: 1000, leaveBalance: 20, usedLeaves: 1, status: 'نشط' },
    { code: 'EMP-007', username: 'EMP-007', mustChangeCredentials: true, name: 'عمر السيد', dept: 'المبيعات', position: 'مندوب مبيعات',
      joinDate: '2024-01-10', phone: '0507777777', email: 'omar@company.com', baseSalary: 9000, allowances: 2000, leaveBalance: 18, usedLeaves: 0, status: 'نشط' },
];

const leaves = [
    { empId: 1, type: 'سنوية', startDate: '2026-04-10', endDate: '2026-04-20', days: 10, reason: 'إجازة عائلية', status: 'معلقة', approver: '-', source: 'تطبيق الجوال', appliedDate: '2026-04-01' },
    { empId: 3, type: 'مرضية', startDate: '2026-04-05', endDate: '2026-04-07', days: 3, reason: 'وعكة صحية', status: 'معتمدة', approver: 'سارة عبدالله', source: 'مكتب HR', appliedDate: '2026-04-04' },
    { empId: 5, type: 'دراسية', startDate: '2026-05-01', endDate: '2026-05-15', days: 15, reason: 'دورة تسويق رقمي', status: 'معلقة', approver: '-', source: 'تطبيق الجوال', appliedDate: '2026-04-08' },
];

const performances = [
    { empId: 1, quarter: 'Q1-2026', score: 95, rating: 'ممتاز', reviewer: 'سارة عبدالله', strengths: 'القيادة، حل المشكلات، سرعة الإنجاز', improvements: 'التفويض', date: '2026-03-30' },
    { empId: 2, quarter: 'Q1-2026', score: 92, rating: 'ممتاز', reviewer: 'أحمد محمد', strengths: 'التواصل، التوظيف، التدريب', improvements: 'التقارير الدورية', date: '2026-03-28' },
    { empId: 3, quarter: 'Q1-2026', score: 88, rating: 'جيد جداً', reviewer: 'أحمد محمد', strengths: 'البرمجة، الابتكار', improvements: 'إدارة الوقت', date: '2026-03-25' },
    { empId: 4, quarter: 'Q1-2026', score: 90, rating: 'ممتاز', reviewer: 'أحمد محمد', strengths: 'الدقة، التحليل المالي', improvements: 'التواصل مع الأقسام', date: '2026-03-22' },
    { empId: 5, quarter: 'Q1-2026', score: 75, rating: 'جيد', reviewer: 'سارة عبدالله', strengths: 'الإبداع، التسويق الرقمي', improvements: 'الالتزام بالمواعيد', date: '2026-03-20' },
    { empId: 6, quarter: 'Q4-2025', score: 82, rating: 'جيد جداً', reviewer: 'سارة عبدالله', strengths: 'المقابلات، الفرز', improvements: 'التقارير', date: '2025-12-20' },
    { empId: 7, quarter: 'Q1-2026', score: 68, rating: 'مقبول', reviewer: 'نورة القحطاني', strengths: 'الإقناع، خدمة العملاء', improvements: 'تحقيق الأهداف', date: '2026-03-18' },
];

const requests = [
    { empId: 1, type: 'طلب ترقية', details: 'طلب ترقية إلى مدير تنفيذي', date: '2026-04-02', status: 'معلقة', read: false, source: 'تطبيق الجوال' },
    { empId: 5, type: 'شكوى', details: 'تأخر صرف بدل النقل', date: '2026-04-05', status: 'معلقة', read: false, source: 'البريد الإلكتروني' },
];

const notifications = [
    { message: '⚠️ تنبيه: طلب إجازة جديد من أحمد محمد', type: 'leave', read: false, createdAt: new Date().toISOString() },
    { message: '📥 طلب ترقية من أحمد محمد بانتظار المراجعة', type: 'request', read: false, createdAt: new Date(Date.now() - 86400000).toISOString() },
];

const trainings = [
    { title: 'أساسيات الأمن السيبراني', provider: 'أكاديمية التقنية', startDate: '2026-05-01', endDate: '2026-05-10', enrolled: JSON.stringify([1, 3, 6]), maxCapacity: 20, cost: 5000, status: 'مفتوح' },
];

const assets = [
    { name: 'لابتوب Dell XPS', serialNumber: 'SN-DELL-001', assignedTo: 1, assignedName: 'أحمد محمد', category: 'أجهزة حاسب', purchaseDate: '2025-06-01', value: 7500, status: 'مُسند' },
    { name: 'طابعة HP LaserJet', serialNumber: 'SN-HP-002', assignedTo: null, assignedName: '-', category: 'طابعات', purchaseDate: '2024-03-15', value: 3200, status: 'متاح' },
];

const settings = [
    { key: 'companyName', value: 'شركة التقنية المتقدمة' },
    { key: 'email', value: 'hr@company.com' },
    { key: 'socialInsurance', value: '11' },
    { key: 'taxRate', value: '5' },
    { key: 'workHours', value: '8' },
    { key: 'workDays', value: '5' },
    { key: 'zkteco', value: 'مفعل' },
    { key: 'subscriptionTier', value: 'starter' },
    // حساب المسؤول — إجبارية التغيير عند أول دخول
    { key: 'adminUsername', value: 'admin' },
    { key: 'adminPasswordHash', value: '' }, // يُملأ أدناه قبل الحفظ
    { key: 'adminMustChange', value: 'true' },
];

// تراخيص تجريبية لمتابعة التفعيل
const dayMs = 86400000;
const iso = (offsetDays) => new Date(Date.now() + offsetDays * dayMs).toISOString().split('T')[0];
const licenses = [
    { key: 'HRMS-A7K2-M9PX-4TQR-8WZ3', company: 'شركة التقنية المتقدمة', email: 'hr@company.com',
      plan: 'starter', status: 'active', issuedAt: iso(-300), expiresAt: iso(65),
      maxEmployees: 50, maxDevices: 3, devicesUsed: 2, lastActivation: new Date(Date.now() - 2 * dayMs).toISOString(),
      note: 'الاشتراك الرئيسي للشركة' },
    { key: 'HRMS-B4M8-QW21-7JHD-3NFK', company: 'مجموعة النخبة التجارية', email: 'admin@elite-group.com',
      plan: 'pro', status: 'pending', issuedAt: iso(-3), expiresAt: iso(362),
      maxEmployees: 250, maxDevices: 5, devicesUsed: 0, lastActivation: null,
      note: 'بانتظار أول تفعيل من العميل' },
    { key: 'HRMS-C9R5-XZ73-2LMV-6PTA', company: 'مصانع الوادي الذهبية', email: 'it@wadi-gold.com',
      plan: 'enterprise', status: 'active', issuedAt: iso(-700), expiresAt: iso(18),
      maxEmployees: 999999, maxDevices: 10, devicesUsed: 4, lastActivation: new Date(Date.now() - 6 * 3600000).toISOString(),
      note: 'ينتهي خلال أسبوعين — تذكير بالتجديد' },
    { key: 'HRMS-D2T8-VB46-9KQE-5RJM', company: 'شركة النور للتجارة', email: 'contact@alnoor.com',
      plan: 'starter', status: 'suspended', issuedAt: iso(-150), expiresAt: iso(215),
      maxEmployees: 50, maxDevices: 3, devicesUsed: 1, lastActivation: new Date(Date.now() - 40 * dayMs).toISOString(),
      note: 'موقوف مؤقتاً بطلب الدعم الفني' },
    { key: 'HRMS-E5Y1-HG92-4XNB-7CKP', company: 'استوديو الإبداع الرقمي', email: 'ceo@creative-dz.com',
      plan: 'free', status: 'active', issuedAt: iso(-60), expiresAt: iso(305),
      maxEmployees: 10, maxDevices: 2, devicesUsed: 1, lastActivation: new Date(Date.now() - 10 * dayMs).toISOString(),
      note: null },
];

const activationLogs = [
    { licenseId: null, licenseKey: 'HRMS-C9R5-XZ73-2LMV-6PTA', company: 'مصانع الوادي الذهبية', action: 'activate', device: 'Windows-Desktop-01', ip: '185.44.12.8', result: 'success', createdAt: new Date(Date.now() - 6 * 3600000).toISOString() },
    { licenseId: null, licenseKey: 'HRMS-A7K2-M9PX-4TQR-8WZ3', company: 'شركة التقنية المتقدمة', action: 'activate', device: 'MacBook-HR-Manager', ip: '41.33.201.14', result: 'success', createdAt: new Date(Date.now() - 2 * dayMs).toISOString() },
    { licenseId: null, licenseKey: 'HRMS-D2T8-VB46-9KQE-5RJM', company: 'شركة النور للتجارة', action: 'suspend', device: 'لوحة تحكم المسؤول', ip: null, result: 'success', createdAt: new Date(Date.now() - 35 * dayMs).toISOString() },
    { licenseId: null, licenseKey: 'HRMS-B4M8-QW21-7JHD-3NFK', company: 'مجموعة النخبة التجارية', action: 'create', device: 'لوحة تحكم المسؤول', ip: null, result: 'success', createdAt: new Date(Date.now() - 3 * dayMs).toISOString() },
    { licenseId: null, licenseKey: 'HRMS-ZZ00-XXXX-XXXX-XXXX', company: '-', action: 'activate', device: 'Unknown-Device', ip: '92.104.55.7', result: 'failed', createdAt: new Date(Date.now() - 1 * dayMs).toISOString() },
];

async function main() {
    console.log('🌱 جارٍ تهيئة قاعدة البيانات...');
    await prisma.$initialize();

    // الموظفون (upsert حسب الكود — آمن عند إعادة التشغيل ويعيد الحقول لقيمها الأصلية)
    for (const emp of employees) {
        await prisma.employee.upsert({
            where: { code: emp.code },
            // إعادة ضبط صريحة: كلمة المرور التجريبية (123456) + تغيير إجباري عند كل تهيئة
            update: { ...emp, passwordHash: null, mustChangeCredentials: true },
            create: { ...emp, passwordHash: null, mustChangeCredentials: true }
        });
    }
    console.log(`✅ الموظفين: ${employees.length}`);

    // الجداول الأخرى: تفريغ ثم إعادة زرع لضمان اتساق البيانات
    await prisma.attendance.deleteMany({});
    await prisma.leave.deleteMany({});
    await prisma.performance.deleteMany({});
    await prisma.request.deleteMany({});
    await prisma.notification.deleteMany({});
    await prisma.training.deleteMany({});
    await prisma.asset.deleteMany({});

    await prisma.leave.createMany({ data: leaves });
    await prisma.performance.createMany({ data: performances });
    await prisma.request.createMany({ data: requests });
    await prisma.notification.createMany({ data: notifications });
    await prisma.training.createMany({ data: trainings });
    await prisma.asset.createMany({ data: assets });

    // تشفير كلمة مرور المسؤول الافتراضية (تُغيَّر إجبارياً عند أول دخول)
    const Encryption = require('../src/security/encryption');
    const adminHashEntry = settings.find((s) => s.key === 'adminPasswordHash');
    if (adminHashEntry) adminHashEntry.value = await Encryption.hashPassword('admin123');

    for (const s of settings) {
        await prisma.setting.upsert({ where: { key: s.key }, update: { value: s.value }, create: s });
    }
    console.log('✅ الإجازات، التقييمات، الطلبات، التنبيهات، التدريب، الأصول، الإعدادات + حساب المسؤول (admin/تغيير إجباري)');

    // التراخيص وسجل التفعيل
    await prisma.license.deleteMany({});
    await prisma.activationLog.deleteMany({});
    await prisma.license.createMany({ data: licenses });
    // ربط السجلات بمفاتيح التراخيص الحقيقية
    const keyToId = {};
    for (const l of await prisma.license.findMany()) keyToId[l.key] = l.id;
    await prisma.activationLog.createMany({
        data: activationLogs.map((log) => ({ ...log, licenseId: keyToId[log.licenseKey] || null }))
    });
    console.log(`✅ التراخيص: ${licenses.length} | سجلات التفعيل: ${activationLogs.length}`);

    // سجلات حضور تجريبية
    const rows = [];
    for (let i = 0; i < 30; i++) {
        const d = new Date(2026, 3, 1 + Math.floor(Math.random() * 30));
        if (d.getDay() === 5 || d.getDay() === 6) continue;
        const emp = employees[Math.floor(Math.random() * employees.length)];
        const empRow = await prisma.employee.findUnique({ where: { code: emp.code } });
        const h = 7 + Math.floor(Math.random() * 3);
        const m = Math.floor(Math.random() * 60);
        rows.push({
            empId: empRow.id,
            date: d.toISOString().split('T')[0],
            checkIn: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
            checkOut: `${15 + Math.floor(Math.random() * 3)}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}`,
            method: Math.random() > 0.5 ? 'بصمة' : 'تطبيق',
            location: 'المقر الرئيسي',
            status: h >= 9 ? 'متأخر' : 'حاضر'
        });
    }
    await prisma.attendance.createMany({ data: rows });
    console.log(`✅ سجلات الحضور: ${rows.length}`);

    console.log('🎉 تهيئة قاعدة البيانات اكتملت بنجاح');
}

main()
    .catch((e) => {
        console.error('❌ فشل التهيئة:', e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
