// src/database/repositories/RequestRepository.js
const prisma = require('../client');

class RequestRepository {
  async getAll() {
    return await prisma.request.findMany({ orderBy: { date: 'desc' } });
  }

  async findByEmpId(empId) {
    return await prisma.request.findMany({
      where: { empId },
      orderBy: { date: 'desc' }
    });
  }

  async findById(id) {
    return await prisma.request.findUnique({ where: { id } });
  }

  async create(data) {
    return await prisma.request.create({ data });
  }

  async update(id, data) {
    return await prisma.request.update({ where: { id }, data });
  }

  async delete(id) {
    return await prisma.request.delete({ where: { id } });
  }

  async markRead(id) {
    return await prisma.request.update({ where: { id }, data: { read: true } });
  }
}

module.exports = new RequestRepository();
