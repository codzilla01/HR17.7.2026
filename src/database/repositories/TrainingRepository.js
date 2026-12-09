// src/database/repositories/TrainingRepository.js
const prisma = require('../client');

class TrainingRepository {
  async getAll() {
    return await prisma.training.findMany({ orderBy: { startDate: 'desc' } });
  }

  async findById(id) {
    return await prisma.training.findUnique({ where: { id } });
  }

  async create(data) {
    return await prisma.training.create({ data });
  }

  async update(id, data) {
    return await prisma.training.update({ where: { id }, data });
  }

  async delete(id) {
    return await prisma.training.delete({ where: { id } });
  }
}

module.exports = new TrainingRepository();
