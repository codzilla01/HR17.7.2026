// src/database/repositories/NotificationRepository.js
const prisma = require('../client');

class NotificationRepository {
  async getAll() {
    return await prisma.notification.findMany({ orderBy: { id: 'desc' } });
  }

  async getUnread() {
    return await prisma.notification.findMany({
      where: { read: false },
      orderBy: { id: 'desc' }
    });
  }

  async create(data) {
    return await prisma.notification.create({ data });
  }

  async markRead(id) {
    return await prisma.notification.update({ where: { id }, data: { read: true } });
  }

  async markAllRead() {
    return await prisma.notification.updateMany({
      where: { read: false },
      data: { read: true }
    });
  }

  async delete(id) {
    return await prisma.notification.delete({ where: { id } });
  }
}

module.exports = new NotificationRepository();
