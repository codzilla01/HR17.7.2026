const LeaveRepo = require('../../../database/repositories/LeaveRepository');
const EmployeeRepo = require('../../../database/repositories/EmployeeRepository');

class LeaveService {
    async getAll() {
        return await LeaveRepo.getAll();
    }

    async getEmployeeLeaves(empId) {
        return await LeaveRepo.findByEmpId(Number(empId));
    }

    // تقديم طلب إجازة جديد مع خصم الرصيد عند الاعتماد
    async applyLeave(data) {
        const employee = await EmployeeRepo.getById(Number(data.empId));
        if (!employee) throw new Error('الموظف غير موجود');

        const leave = await LeaveRepo.create({
            empId: Number(data.empId),
            type: data.type || 'سنوية',
            startDate: data.startDate,
            endDate: data.endDate,
            days: Number(data.days) || 1,
            reason: data.reason || '',
            status: 'معلقة',
            approver: null,
            source: data.source || 'بوابة الموظفين',
            appliedDate: data.appliedDate || new Date().toISOString().split('T')[0]
        });

        // إشعار للموارد البشرية
        const prisma = require('../../../database/client');
        await prisma.notification.create({
            data: {
                message: `⚠️ طلب إجازة جديد من ${employee.name} (${leave.type} - ${leave.days} يوم)`,
                type: 'leave',
                read: false,
                createdAt: new Date().toISOString()
            }
        });

        return leave;
    }

    async approveLeave(id, approver) {
        const leave = await LeaveRepo.findById(Number(id));
        if (!leave) throw new Error('طلب الإجازة غير موجود');
        if (leave.status === 'معتمدة') return leave;

        const updated = await LeaveRepo.update(Number(id), {
            status: 'معتمدة',
            approver: approver || 'الإدارة'
        });

        // خصم الأيام من رصيد الموظف
        const employee = await EmployeeRepo.getById(leave.empId);
        if (employee) {
            await EmployeeRepo.update(employee.id, {
                usedLeaves: (employee.usedLeaves || 0) + leave.days,
                leaveBalance: Math.max(0, (employee.leaveBalance || 0) - leave.days)
            });
        }
        return updated;
    }

    async rejectLeave(id, approver) {
        const leave = await LeaveRepo.findById(Number(id));
        if (!leave) throw new Error('طلب الإجازة غير موجود');
        return await LeaveRepo.update(Number(id), {
            status: 'مرفوضة',
            approver: approver || 'الإدارة'
        });
    }

    async deleteLeave(id) {
        return await LeaveRepo.delete(Number(id));
    }
}
module.exports = new LeaveService();
