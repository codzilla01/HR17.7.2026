// src/database/repositories/AttendanceRepository.js
const prisma = require('../client');

class AttendanceRepository {
  async getAll() {
    return await prisma.attendance.findMany({ orderBy: { date: 'desc' } });
  }

  async findByEmpId(empId) {
    return await prisma.attendance.findMany({
      where: { empId },
      orderBy: { date: 'desc' }
    });
  }

  async findById(id) {
    return await prisma.attendance.findUnique({ where: { id } });
  }

  async create(data) {
    return await prisma.attendance.create({ data });
  }

  async update(id, data) {
    return await prisma.attendance.update({ where: { id }, data });
  }

  async delete(id) {
    return await prisma.attendance.delete({ where: { id } });
  }

  async getMonthlyStats(year, month) {
    // month: 1-12
    const all = await prisma.attendance.findMany();
    return all.filter((a) => {
      const [y, m] = a.date.split('-').map(Number);
      return y === year && m === month;
    });
  }
}

module.exports = new AttendanceRepository();
