// src/database/repositories/PerformanceRepository.js
const prisma = require('../client');

class PerformanceRepository {
  async getAll() {
    return await prisma.performance.findMany({ orderBy: { date: 'desc' } });
  }

  async findByEmpId(empId) {
    return await prisma.performance.findMany({
      where: { empId },
      orderBy: { date: 'desc' }
    });
  }

  async findById(id) {
    return await prisma.performance.findUnique({ where: { id } });
  }

  async create(data) {
    return await prisma.performance.create({ data });
  }

  async update(id, data) {
    return await prisma.performance.update({ where: { id }, data });
  }

  async delete(id) {
    return await prisma.performance.delete({ where: { id } });
  }

  async getTopPerformer() {
    const top = await prisma.performance.findMany({
      orderBy: { score: 'desc' },
      take: 1,
      include: { employee: true }
    });
    return top[0] || null;
  }
}

module.exports = new PerformanceRepository();
