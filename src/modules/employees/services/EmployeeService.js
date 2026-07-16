const EmployeeRepo = require('../../../database/repositories/EmployeeRepository');

class EmployeeService {
    async getAllEmployees() {
        return await EmployeeRepo.getAll();
    }

    async addEmployee(data) {
        return await EmployeeRepo.create(data);
    }
}
module.exports = new EmployeeService();