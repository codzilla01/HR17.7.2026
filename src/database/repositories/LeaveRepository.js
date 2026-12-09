// src/database/repositories/LeaveRepository.js
const prisma = require('../client');

class LeaveRepository {
  async getAll() {
    return await prisma.leave.findMany({ orderBy: { appliedDate: 'desc' } });
  }

  async findByEmpId(empId) {
    return await prisma.leave.findMany({
      where: { empId },
      orderBy: { appliedDate: 'desc' }
    });
  }

  async findById(id) {
    return await prisma.leave.findUnique({ where: { id } });
  }

  async create(data) {
    return await prisma.leave.create({ data });
  }

  async update(id, data) {
    return await prisma.leave.update({ where: { id }, data });
  }

  async delete(id) {
    return await prisma.leave.delete({ where: { id } });
  }
}

module.exports = new LeaveRepository();
