// اختبارات منطق «متابعة العملاء» — يُستخرج من أداة المطور المستقلة (dev-console/DevConsole.html) ويُختبر مباشرة (بلا DOM)
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'dev-console', 'DevConsole.html'), 'utf8');
const start = html.indexOf('function buildCustomers()');
const end = html.indexOf('function renderCustomers()');
if (start < 0 || end < 0 || end <= start) throw new Error('buildCustomers غير موجودة في أداة المطور (DevConsole.html)');
const buildSrc = html.slice(start, end);

function runBuild(subsState) {
    // الدالة تعتمد على subsState فقط — نمررها كمعامل
    return new Function('subsState', `${buildSrc}; return buildCustomers();`)(subsState);
}

const plans = [
    { id: 'starter', name: 'الأساسية (Starter)' },
    { id: 'pro', name: 'الاحترافية (Pro)' }
];

describe('متابعة العملاء — تجميع التراخيص والنشاط', () => {
    test('يجمع عدة تراخيص لنفس العميل ويحسب الحالة والانتهاء', () => {
        const subsState = {
            plans,
            licenses: [
                { id: 1, key: 'HRMS-AAAA-1111-2222-3333', company: 'شركة النور', email: 'a@noor.com', plan: 'pro',
                    status: 'active', effectiveStatus: 'active', devicesUsed: 2, maxDevices: 3,
                    daysLeft: 10, lastActivation: '2026-12-10T10:00:00Z' },
                { id: 2, key: 'HRMS-BBBB-1111-2222-3333', company: 'شركة النور', email: null, plan: 'starter',
                    status: 'expired', effectiveStatus: 'expired', devicesUsed: 1, maxDevices: 1,
                    daysLeft: null, lastActivation: null },
                { id: 3, key: 'HRMS-CCCC-1111-2222-3333', company: 'أكمي للتجارة', email: 'info@acme.com', plan: 'starter',
                    status: 'active', effectiveStatus: 'active', devicesUsed: 1, maxDevices: 3,
                    daysLeft: 200, lastActivation: '2026-12-01T10:00:00Z' }
            ],
            logs: [
                { licenseKey: 'HRMS-AAAA-1111-2222-3333', company: 'شركة النور', createdAt: '2026-12-11T09:00:00Z' }
            ]
        };

        const customers = runBuild(subsState);
        expect(customers).toHaveLength(2);

        const noor = customers.find((c) => c.company === 'شركة النور');
        expect(noor.total).toBe(2);
        expect(noor.activeCount).toBe(1);
        expect(noor.email).toBe('a@noor.com');
        expect(noor.minDays).toBe(10);
        expect(noor.status).toBe('expiring');          // نشط لكن ينتهي خلال ≤30 يوم
        expect(noor.devicesUsed).toBe(3);              // 2 + 1
        expect(noor.maxDevices).toBe(4);
        expect(noor.plans).toHaveLength(2);
        expect(noor.lastSeen).toBe(new Date('2026-12-11T09:00:00Z').getTime()); // أحدث ظهور من السجل

        const acme = customers.find((c) => c.company === 'أكمي للتجارة');
        expect(acme.status).toBe('active');
        expect(acme.total).toBe(1);
    });

    test('الحالات: موقوف ومنتهٍ وبانتظار', () => {
        const subsState = {
            plans,
            licenses: [
                { id: 1, key: 'K1', company: 'موقوفة', plan: 'starter', status: 'suspended', effectiveStatus: 'suspended', devicesUsed: 0, maxDevices: 1, daysLeft: 100, lastActivation: null },
                { id: 2, key: 'K2', company: 'منتهية', plan: 'starter', status: 'expired', effectiveStatus: 'expired', devicesUsed: 0, maxDevices: 1, daysLeft: null, lastActivation: null },
                { id: 3, key: 'K3', company: 'جديدة', plan: 'starter', status: 'pending', effectiveStatus: 'pending', devicesUsed: 0, maxDevices: 1, daysLeft: 30, lastActivation: null }
            ],
            logs: []
        };
        const customers = runBuild(subsState);
        expect(customers.find((c) => c.company === 'موقوفة').status).toBe('suspended');
        expect(customers.find((c) => c.company === 'منتهية').status).toBe('expired');
        expect(customers.find((c) => c.company === 'جديدة').status).toBe('pending');
    });

    test('قائمة فارغة تعيد مصفوفة فارغة', () => {
        expect(runBuild({ plans: [], licenses: [], logs: [] })).toEqual([]);
    });
});
