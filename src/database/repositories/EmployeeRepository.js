// src/database/repositories/EmployeeRepository.js
const prisma = require('../client');

class EmployeeRepository {
  async getAllActive() {
    return await prisma.employee.findMany({
      where: { status: 'نشط' }
    });
  }

  async getAll() {
    return await prisma.employee.findMany();
  }

  async getById(id) {
    return await prisma.employee.findUnique({
      where: { id },
      include: { attendances: true, leaves: true, performances: true }
    });
  }

  async create(data) {
    return await prisma.employee.create({ data });
  }

  async update(id, data) {
    return await prisma.employee.update({
      where: { id },
      data
    });
  }

  async delete(id) {
    return await prisma.employee.delete({ where: { id } });
  }
}

module.exports = new EmployeeRepository();

// إضافة دعم الـ Pagination داخل EmployeeRepository
async function getPaginated(page = 1, limit = 20) {
  return await prisma.employee.findMany({
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { name: 'asc' }
  });
}