// اختبارات محرك قاعدة البيانات المدمج (Built-in SQLite Engine)
// يتحقق من توافق الواجهة مع Prisma Client: CRUD + Where + Pagination + Relations
const fs = require('fs');
const os = require('os');
const path = require('path');

// قاعدة بيانات مؤقتة لكل ملف اختبار — قبل فحص أي وحدة
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hrms-db-'));
process.env.HRMS_DB_PATH = path.join(tmpDir, 'test.db');

const prisma = require('../src/database/client');

beforeAll(async () => {
    await prisma.$initialize();
});

afterAll(async () => {
    await prisma.$disconnect();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('محرك قاعدة البيانات المدمج', () => {
    let empId;

    test('create + findUnique', async () => {
        const emp = await prisma.employee.create({
            data: {
                code: 'EMP-T1', name: 'موظف اختبار', dept: 'الاختبارات',
                position: 'مختبر', joinDate: '2026-01-01',
                baseSalary: 10000, allowances: 500, status: 'نشط'
            }
        });
        expect(emp.id).toBeDefined();
        empId = emp.id;

        const found = await prisma.employee.findUnique({ where: { code: 'EMP-T1' } });
        expect(found.name).toBe('موظف اختبار');
        expect(found.leaveBalance).toBe(30); // القيمة الافتراضية
    });

    test('findMany مع where و orderBy', async () => {
        await prisma.employee.create({
            data: {
                code: 'EMP-T2', name: 'أحمد الاختبار', dept: 'الاختبارات',
                position: 'مطور', joinDate: '2026-01-02',
                baseSalary: 20000, status: 'نشط'
            }
        });
        const actives = await prisma.employee.findMany({
            where: { status: 'نشط' },
            orderBy: { name: 'asc' }
        });
        expect(actives.length).toBeGreaterThanOrEqual(2);

        const inactive = await prisma.employee.findMany({ where: { status: 'مسودة' } });
        expect(inactive.length).toBe(0);
    });

    test('Pagination: skip/take', async () => {
        const page1 = await prisma.employee.findMany({ orderBy: { id: 'asc' }, skip: 0, take: 1 });
        const page2 = await prisma.employee.findMany({ orderBy: { id: 'asc' }, skip: 1, take: 1 });
        expect(page1).toHaveLength(1);
        expect(page2).toHaveLength(1);
        expect(page1[0].id).not.toBe(page2[0].id);
    });

    test('update + count', async () => {
        await prisma.employee.update({ where: { id: empId }, data: { baseSalary: 15000 } });
        const updated = await prisma.employee.findUnique({ where: { id: empId } });
        expect(updated.baseSalary).toBe(15000);

        const total = await prisma.employee.count();
        expect(total).toBe(2);
    });

    test('upsert حسب المفتاح الفريد', async () => {
        await prisma.employee.upsert({
            where: { code: 'EMP-T1' },
            update: { name: 'موظف محدث' },
            create: { code: 'EMP-T1', name: 'جديد', dept: 'x', position: 'y', joinDate: '2026-01-01', baseSalary: 1 }
        });
        const emp = await prisma.employee.findUnique({ where: { code: 'EMP-T1' } });
        expect(emp.name).toBe('موظف محدث');
        expect(await prisma.employee.count()).toBe(2); // لا تكرار
    });

    test('العلاقات include: موظف ← حضور', async () => {
        await prisma.attendance.create({
            data: {
                empId, date: '2026-04-01', checkIn: '08:30',
                checkOut: '17:00', method: 'بصمة', location: 'المقر', status: 'حاضر'
            }
        });
        const emp = await prisma.employee.findUnique({
            where: { id: empId },
            include: { attendances: true }
        });
        expect(emp.attendances).toHaveLength(1);
        expect(emp.attendances[0].checkIn).toBe('08:30');
    });

    test('العكسية include: حضور ← موظف', async () => {
        const [att] = await prisma.attendance.findMany({
            where: { empId },
            include: { employee: true }
        });
        expect(att.employee).not.toBeNull();
        expect(att.employee.code).toBe('EMP-T1');
    });

    test('boolean columns تُقرأ كـ true/false', async () => {
        await prisma.request.create({
            data: {
                empId, type: 'طلب عام', details: 'تفاصيل', date: '2026-04-01',
                read: false, source: 'اختبار'
            }
        });
        const [req] = await prisma.request.findMany({ where: { read: false } });
        expect(req.read).toBe(false);
        await prisma.request.update({ where: { id: req.id }, data: { read: true } });
        const [req2] = await prisma.request.findMany({ where: { read: true } });
        expect(req2.read).toBe(true);
    });

    test('aggregate _avg', async () => {
        await prisma.performance.createMany({
            data: [
                { empId, quarter: 'Q1', score: 80, rating: 'جيد', reviewer: 'a', date: '2026-03-01' },
                { empId, quarter: 'Q2', score: 90, rating: 'ممتاز', reviewer: 'a', date: '2026-06-01' }
            ]
        });
        const result = await prisma.performance.aggregate({ _avg: { score: true } });
        expect(result._avg.score).toBe(85);
    });

    test('deleteMany + delete', async () => {
        const { count } = await prisma.performance.deleteMany({});
        expect(count).toBe(2);

        const att = await prisma.attendance.findFirst
            ? await prisma.attendance.findMany({ take: 1 })
            : await prisma.attendance.findMany({ take: 1 });
        await prisma.attendance.delete({ where: { id: att[0].id } });
        expect(await prisma.attendance.count()).toBe(0);
    });

    test('البيانات محفوظة في الملف (Persistence)', async () => {
        expect(fs.existsSync(process.env.HRMS_DB_PATH)).toBe(true);
        const size = fs.statSync(process.env.HRMS_DB_PATH).size;
        expect(size).toBeGreaterThan(0);
    });
});
