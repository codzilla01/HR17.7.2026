// scripts/seed.js — تهيئة قاعدة البيانات بالبيانات الأولية (موظفون، إجازات، أداء، ...)
// التشغيل: npm run seed
const prisma = require('../src/database/client');

const employees = [
    { code: 'EMP-001', name: 'أحمد محمد', dept: 'تقنية المعلومات', position: 'مدير تقنية المعلومات',
      joinDate: '2020-03-15', phone: '0501111111', email: 'ahmed@company.com', baseSalary: 22000, allowances: 3500, leaveBalance: 30, usedLeaves: 5, status: 'نشط' },
    { code: 'EMP-002', name: 'سارة عبدالله', dept: 'الموارد البشرية', position: 'مديرة الموارد البشرية',
      joinDate: '2019-07-01', phone: '0502222222', email: 'sara@company.com', baseSalary: 18000, allowances: 2500, leaveBalance: 30, usedLeaves: 8, status: 'نشط' },
    { code: 'EMP-003', name: 'خالد العتيبي', dept: 'تقنية المعلومات', position: 'مطور أول',
      joinDate: '2021-01-10', phone: '0503333333', email: 'khaled@company.com', baseSalary: 16000, allowances: 2000, leaveBalance: 25, usedLeaves: 3, status: 'نشط' },
    { code: 'EMP-004', name: 'نورة القحطاني', dept: 'المالية', position: 'مديرة مالية',
      joinDate: '2018-11-20', phone: '0504444444', email: 'noura@company.com', baseSalary: 20000, allowances: 3000, leaveBalance: 28, usedLeaves: 10, status: 'نشط' },
    { code: 'EMP-005', name: 'فيصل الحربي', dept: 'التسويق', position: 'أخصائي تسويق',
      joinDate: '2022-05-15', phone: '0505555555', email: 'faisal@company.com', baseSalary: 12000, allowances: 1500, leaveBalance: 22, usedLeaves: 2, status: 'نشط' },
    { code: 'EMP-006', name: 'منى الشمري', dept: 'الموارد البشرية', position: 'أخصائية توظيف',
      joinDate: '2023-02-01', phone: '0506666666', email: 'mona@company.com', baseSalary: 11000, allowances: 1000, leaveBalance: 20, usedLeaves: 1, status: 'نشط' },
    { code: 'EMP-007', name: 'عمر السيد', dept: 'المبيعات', position: 'مندوب مبيعات',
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
];

async function main() {
    console.log('🌱 جارٍ تهيئة قاعدة البيانات...');
    await prisma.$initialize();

    // الموظفون (upsert حسب الكود — آمن عند إعادة التشغيل ويعيد الحقول لقيمها الأصلية)
    for (const emp of employees) {
        await prisma.employee.upsert({
            where: { code: emp.code },
            update: { ...emp },
            create: emp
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

    for (const s of settings) {
        await prisma.setting.upsert({ where: { key: s.key }, update: { value: s.value }, create: s });
    }
    console.log('✅ الإجازات، التقييمات، الطلبات، التنبيهات، التدريب، الأصول، الإعدادات');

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
