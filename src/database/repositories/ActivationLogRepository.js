// src/database/repositories/ActivationLogRepository.js
const prisma = require('../client');

class ActivationLogRepository {
  async getAll() {
    return await prisma.activationLog.findMany({ orderBy: { id: 'desc' } });
  }

  async getRecent(limit = 50) {
    return await prisma.activationLog.findMany({
      orderBy: { id: 'desc' },
      take: limit
    });
  }

  async findByLicenseKey(licenseKey) {
    const all = await prisma.activationLog.findMany({ orderBy: { id: 'desc' } });
    return all.filter((l) => l.licenseKey === licenseKey);
  }

  async create(data) {
    return await prisma.activationLog.create({ data });
  }

  async countToday(todayPrefix) {
    const all = await prisma.activationLog.findMany();
    return all.filter((l) => String(l.createdAt).startsWith(todayPrefix)).length;
  }
}

module.exports = new ActivationLogRepository();
