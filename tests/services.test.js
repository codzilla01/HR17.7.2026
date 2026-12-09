// اختبارات الخدمات الأساسية: الإجازات، الأداء، الطلبات، التنبيهات، التدريب، الأصول، الإعدادات
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hrms-svc-'));
process.env.HRMS_DB_PATH = path.join(tmpDir, 'services.db');

const prisma = require('../src/database/client');
const EmployeeService = require('../src/modules/employees/services/EmployeeService');
const LeaveService = require('../src/modules/leaves/services/LeaveService');
const PerformanceService = require('../src/modules/performance/services/PerformanceService');
const RequestService = require('../src/modules/requests/services/RequestService');
const NotificationService = require('../src/modules/notifications/services/NotificationService');
const TrainingService = require('../src/modules/trainings/services/TrainingService');
const AssetService = require('../src/modules/assets/services/AssetService');
const SettingsService = require('../src/modules/settings/services/SettingsService');
const AttendanceService = require('../src/modules/attendance/services/AttendanceService');

beforeAll(async () => {
    await prisma.$initialize();
    await prisma.employee.create({
        data: {
            code: 'EMP-S1', name: 'سارة الاختبار', dept: 'الموارد البشرية',
            position: 'مديرة', joinDate: '2021-01-01', baseSalary: 18000,
            leaveBalance: 30, usedLeaves: 0, status: 'نشط'
        }
    });
});

afterAll(async () => {
    await prisma.$disconnect();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('EmployeeService', () => {
    test('إضافة وقراءة موظف', async () => {
        const emp = await EmployeeService.addEmployee({
            code: 'EMP-S2', name: 'موظف جديد', dept: 'المالية',
            position: 'محاسب', joinDate: '2026-01-01', baseSalary: 9000
        });
        expect(emp.id).toBeDefined();
        const all = await EmployeeService.getAllEmployees();
        expect(all.length).toBe(2);
    });

    test('تحديث موظف', async () => {
        const [emp] = await EmployeeService.getAllEmployees();
        await EmployeeService.updateEmployee(emp.id, { baseSalary: 19000 });
        const updated = await EmployeeService.getEmployeeById(emp.id);
        expect(updated.baseSalary).toBe(19000);
    });
});

describe('LeaveService', () => {
    let leaveId;

    test('تقديم طلب إجازة + إشعار تلقائي', async () => {
        const emp = (await EmployeeService.getAllEmployees())[0];
        const leave = await LeaveService.applyLeave({
            empId: emp.id, type: 'سنوية',
            startDate: '2026-07-01', endDate: '2026-07-05',
            days: 5, reason: 'إجازة صيفية'
        });
        expect(leave.status).toBe('معلقة');
        leaveId = leave.id;

        const notifs = await NotificationService.getAll();
        expect(notifs.some(n => n.message.includes('طلب إجازة جديد'))).toBe(true);
    });

    test('اعتماد الإجازة يخصم من الرصيد', async () => {
        const emp = (await EmployeeService.getAllEmployees())[0];
        const before = emp.leaveBalance;

        await LeaveService.approveLeave(leaveId, 'مدير الموارد البشرية');
        const after = await EmployeeService.getEmployeeById(emp.id);

        expect(after.leaveBalance).toBe(before - 5);
        expect(after.usedLeaves).toBe(5);
    });

    test('رفض إجازة لا يخصم الرصيد', async () => {
        const emp = (await EmployeeService.getAllEmployees())[0];
        const before = (await EmployeeService.getEmployeeById(emp.id)).leaveBalance;

        const leave = await LeaveService.applyLeave({
            empId: emp.id, type: 'طارئة',
            startDate: '2026-08-01', endDate: '2026-08-02',
            days: 2, reason: 'ظرف طارئ'
        });
        await LeaveService.rejectLeave(leave.id, 'المدير');

        const after = (await EmployeeService.getEmployeeById(emp.id)).leaveBalance;
        expect(after).toBe(before);
        const rejected = (await LeaveService.getAll()).find(l => l.id === leave.id);
        expect(rejected.status).toBe('مرفوضة');
    });
});

describe('PerformanceService', () => {
    test('إضافة تقييم + اشتقاق التقدير', async () => {
        const emp = (await EmployeeService.getAllEmployees())[0];
        const perf = await PerformanceService.addPerformance({
            empId: emp.id, quarter: 'Q3-2026', score: 95, reviewer: 'المدير العام'
        });
        expect(perf.rating).toBe('ممتاز'); // مُشتق من الدرجة
    });

    test('الملخص: المتوسط + الأفضل', async () => {
        const summary = await PerformanceService.getSummary();
        expect(summary.average).toBeGreaterThan(0);
        expect(summary.top).not.toBeNull();
        expect(summary.top.score).toBe(95);
    });
});

describe('RequestService + NotificationService', () => {
    test('طلب جديد ينشئ إشعاراً', async () => {
        const emp = (await EmployeeService.getAllEmployees())[0];
        const before = (await NotificationService.getAll()).length;

        const req = await RequestService.addRequest({
            empId: emp.id, type: 'طلب تدريب', details: 'دورة إدارة المشاريع'
        });
        expect(req.status).toBe('معلقة');

        const after = await NotificationService.getAll();
        expect(after.length).toBe(before + 1);
    });

    test('تحديث حالة الطلب + قراءته', async () => {
        const [req] = await RequestService.getAll();
        await RequestService.updateRequestStatus(req.id, 'معتمد', 'المدير');
        const updated = (await RequestService.getAll()).find(r => r.id === req.id);
        expect(updated.status).toBe('معتمد');
        expect(updated.read).toBe(true);
        expect(updated.processedBy).toBe('المدير');
    });

    test('تعليم الكل كمقروء', async () => {
        await NotificationService.markAllRead();
        const unread = await NotificationService.getUnread();
        expect(unread.length).toBe(0);
    });
});

describe('TrainingService + AssetService + SettingsService + AttendanceService', () => {
    test('التدريب: حفظ دورة والتسجيل فيها', async () => {
        const t = await TrainingService.saveTraining({
            title: 'دورة الاختبار', provider: 'الأكاديمية',
            startDate: '2026-09-01', endDate: '2026-09-05',
            maxCapacity: 2, cost: 1000
        });
        await TrainingService.enroll(t.id, 1);
        await TrainingService.enroll(t.id, 2);

        await expect(TrainingService.enroll(t.id, 3)).rejects.toThrow('الدورة مكتملة العدد');

        const list = await TrainingService.getAll();
        expect(list[0].enrolled).toEqual([1, 2]);
    });

    test('الأصول: إسناد وأرشفة', async () => {
        const asset = await AssetService.saveAsset({
            name: 'شاشة Samsung', serialNumber: 'SN-SAM-TEST',
            category: 'شاشات', purchaseDate: '2026-01-01', value: 1200
        });
        expect(asset.status).toBe('متاح');

        await AssetService.assignAsset(asset.id, 1, 'موظف اختبار');
        const [updated] = (await AssetService.getAll()).filter(a => a.id === asset.id);
        expect(updated.status).toBe('مُسند');
        expect(updated.assignedName).toBe('موظف اختبار');
    });

    test('الإعدادات: حفظ واستعادة', async () => {
        const before = await SettingsService.getSettings();
        expect(before.companyName).toBeTruthy();

        await SettingsService.saveSettings({ companyName: 'شركة اختبار', taxRate: '7' });
        const after = await SettingsService.getSettings();
        expect(after.companyName).toBe('شركة اختبار');
        expect(after.taxRate).toBe('7');
    });

    test('الحضور: تسجيل سريع (حضور ثم انصراف)', async () => {
        const emp = (await EmployeeService.getAllEmployees())[0];
        const first = await AttendanceService.quickPunch(emp.id, 'تطبيق', 'البوابة');
        expect(first.checkIn).toBeTruthy();
        expect(first.checkOut).toBeNull();

        const second = await AttendanceService.quickPunch(emp.id, 'تطبيق', 'البوابة');
        expect(second.id).toBe(first.id); // نفس السجل
        expect(second.checkOut).toBeTruthy();

        const records = await AttendanceService.getEmployeeAttendance(emp.id);
        expect(records.length).toBe(1);
    });
});
