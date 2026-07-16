const AttendanceRepo = require('../../../database/repositories/AttendanceRepository');

class AttendanceService {
    async recordCheckIn(data) {
        return await AttendanceRepo.create(data);
    }

    async getEmployeeAttendance(empId) {
        return await AttendanceRepo.findByEmpId(empId);
    }
}
module.exports = new AttendanceService();