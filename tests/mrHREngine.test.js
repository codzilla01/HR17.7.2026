// اختبارات محرك الذكاء الاصطناعي Mr.HR
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hrms-ai-'));
process.env.HRMS_DB_PATH = path.join(tmpDir, 'ai.db');

const prisma = require('../src/database/client');
const MrHREngine = require('../src/modules/ai/services/MrHREngine');

beforeAll(async () => {
    await prisma.$initialize();
    await prisma.employee.createMany({
        data: [
            { code: 'EMP-A1', name: 'أحمد', dept: 'IT', position: 'مطور', joinDate: '2020-01-01', baseSalary: 20000, status: 'نشط' },
            { code: 'EMP-A2', name: 'سارة', dept: 'HR', position: 'مديرة', joinDate: '2019-01-01', baseSalary: 10000, status: 'نشط' }
        ]
    });
    const emp = await prisma.employee.findUnique({ where: { code: 'EMP-A1' } });
    await prisma.performance.create({
        data: { empId: emp.id, quarter: 'Q1', score: 97, rating: 'ممتاز', reviewer: 'المدير', date: '2026-03-01' }
    });
});

afterAll(async () => {
    require('../src/utils/cacheManager').clear(); // إلغاء مؤقتات الكاش المعلقة
    await prisma.$disconnect();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('MrHREngine.processCommand', () => {
    test('متوسط الرواتب', async () => {
        const answer = await MrHREngine.processCommand('ما هو متوسط الرواتب؟');
        expect(answer).toContain('متوسط الرواتب');
        expect(answer).toContain('15'); // (20000+10000)/2
    });

    test('أفضل أداء', async () => {
        const answer = await MrHREngine.processCommand('من أفضل أداء في الشركة؟');
        expect(answer).toContain('أحمد');
        expect(answer).toContain('97');
    });

    test('عدد الموظفين', async () => {
        const answer = await MrHREngine.processCommand('كم عدد الموظفين؟');
        expect(answer).toContain('2');
    });

    test('الطلبات المعلقة', async () => {
        const answer = await MrHREngine.processCommand('ما الطلبات المعلقة؟');
        expect(answer).toContain('الطلبات المعلقة');
    });

    test('إجابة افتراضية لسؤال غير معروف', async () => {
        const answer = await MrHREngine.processCommand('ما الطقس في مصر؟');
        expect(answer).toContain('Mr.HR');
    });

    test('لا ينهار على مدخلات فارغة', async () => {
        const answer = await MrHREngine.processCommand('');
        expect(typeof answer).toBe('string');
        expect(answer.length).toBeGreaterThan(0);
    });
});
