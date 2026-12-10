// src/database/repositories/EmployeeRepository.js
const prisma = require('../client');

class EmployeeRepository {
  async getAllActive() {
    return await prisma.employee.findMany({
      where: { status: 'نشط' }
    });
  }

  async getAll() {
    return await prisma.employee.findMany({ orderBy: { id: 'asc' } });
  }

  async getById(id) {
    return await prisma.employee.findUnique({
      where: { id },
      include: { attendances: true, leaves: true, performances: true }
    });
  }

  async getByCode(code) {
    return await prisma.employee.findUnique({ where: { code } });
  }

  async getByUsername(username) {
    if (!username) return null;
    return await prisma.employee.findUnique({ where: { username } });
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

  // دعم الـ Pagination
  async getPaginated(page = 1, limit = 20) {
    const [items, total] = await Promise.all([
      prisma.employee.findMany({
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' }
      }),
      prisma.employee.count()
    ]);
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }
}

module.exports = new EmployeeRepository();
