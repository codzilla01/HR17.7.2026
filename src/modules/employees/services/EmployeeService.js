const EmployeeRepo = require('../../../database/repositories/EmployeeRepository');

class EmployeeService {
    async getAllEmployees() {
        return await EmployeeRepo.getAll();
    }

    async getEmployeeById(id) {
        return await EmployeeRepo.getById(Number(id));
    }

    async addEmployee(data) {
        return await EmployeeRepo.create({
            code: data.code,
            // الموظف الجديد: اسم مستخدم افتراضي = الكود + مُلزم بتغيير بيانات الدخول أول مرة
            username: data.username || data.code,
            name: data.name,
            dept: data.dept,
            position: data.position,
            joinDate: data.joinDate || new Date().toISOString().split('T')[0],
            phone: data.phone || null,
            email: data.email || null,
            baseSalary: Number(data.baseSalary) || 0,
            allowances: Number(data.allowances) || 0,
            leaveBalance: data.leaveBalance !== undefined ? Number(data.leaveBalance) : 30,
            usedLeaves: Number(data.usedLeaves) || 0,
            status: data.status || 'نشط',
            mustChangeCredentials: data.mustChangeCredentials !== undefined ? data.mustChangeCredentials : true
        });
    }

    async updateEmployee(id, data) {
        const payload = { ...data };
        delete payload.id;
        if (payload.baseSalary !== undefined) payload.baseSalary = Number(payload.baseSalary);
        if (payload.allowances !== undefined) payload.allowances = Number(payload.allowances);
        return await EmployeeRepo.update(Number(id), payload);
    }

    async deleteEmployee(id) {
        return await EmployeeRepo.delete(Number(id));
    }

    async getPaginated(page = 1, limit = 20) {
        return await EmployeeRepo.getPaginated(page, limit);
    }
}
module.exports = new EmployeeService();
