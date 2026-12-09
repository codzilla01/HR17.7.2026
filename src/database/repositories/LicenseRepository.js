// src/database/repositories/LicenseRepository.js
const prisma = require('../client');

class LicenseRepository {
  async getAll() {
    return await prisma.license.findMany({ orderBy: { id: 'desc' } });
  }

  async getById(id) {
    return await prisma.license.findUnique({ where: { id } });
  }

  async getByKey(key) {
    return await prisma.license.findUnique({ where: { key } });
  }

  async create(data) {
    return await prisma.license.create({ data });
  }

  async update(id, data) {
    return await prisma.license.update({ where: { id }, data });
  }

  async delete(id) {
    return await prisma.license.delete({ where: { id } });
  }

  async findByCompany(company) {
    const all = await prisma.license.findMany({ orderBy: { id: 'desc' } });
    return all.filter((l) => l.company === company);
  }
}

module.exports = new LicenseRepository();
