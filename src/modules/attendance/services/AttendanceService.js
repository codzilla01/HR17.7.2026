const AttendanceRepo = require('../../../database/repositories/AttendanceRepository');
const prisma = require('../../../database/client');

class AttendanceService {
    async getAll() {
        return await AttendanceRepo.getAll();
    }

    async recordCheckIn(data) {
        return await AttendanceRepo.create(data);
    }

    async getEmployeeAttendance(empId) {
        return await AttendanceRepo.findByEmpId(Number(empId));
    }

    async updateAttendance(id, updates) {
        return await AttendanceRepo.update(Number(id), updates);
    }

    async deleteAttendance(id) {
        return await AttendanceRepo.delete(Number(id));
    }

    // تسجيل حضور/انصراف سريع لموظف في تاريخ اليوم
    async quickPunch(empId, method = 'تطبيق', location = 'المقر الرئيسي') {
        const employee = await prisma.employee.findUnique({ where: { id: Number(empId) } });
        if (!employee) throw new Error('الموظف غير موجود');

        const today = new Date().toISOString().split('T')[0];
        const existing = (await AttendanceRepo.findByEmpId(Number(empId)))
            .find((a) => a.date === today);

        const now = new Date();
        const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

        if (existing) {
            // آخر مرة = انصراف
            return await AttendanceRepo.update(existing.id, { checkOut: hhmm });
        }

        const late = now.getHours() >= 9;
        return await AttendanceRepo.create({
            empId: Number(empId),
            date: today,
            checkIn: hhmm,
            checkOut: null,
            method,
            location,
            status: late ? 'متأخر' : 'حاضر'
        });
    }
}
module.exports = new AttendanceService();
