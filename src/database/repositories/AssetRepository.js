// src/database/repositories/AssetRepository.js
const prisma = require('../client');

class AssetRepository {
  async getAll() {
    return await prisma.asset.findMany({ orderBy: { id: 'desc' } });
  }

  async findById(id) {
    return await prisma.asset.findUnique({ where: { id } });
  }

  async create(data) {
    return await prisma.asset.create({ data });
  }

  async update(id, data) {
    return await prisma.asset.update({ where: { id }, data });
  }

  async delete(id) {
    return await prisma.asset.delete({ where: { id } });
  }
}

module.exports = new AssetRepository();
