const NotificationRepo = require('../../../database/repositories/NotificationRepository');

class NotificationService {
    async getAll() {
        return await NotificationRepo.getAll();
    }

    async getUnread() {
        return await NotificationRepo.getUnread();
    }

    async addNotification(data) {
        return await NotificationRepo.create({
            message: data.message,
            type: data.type || 'info',
            read: false,
            createdAt: data.createdAt || new Date().toISOString()
        });
    }

    async markRead(id) {
        return await NotificationRepo.markRead(Number(id));
    }

    async markAllRead() {
        return await NotificationRepo.markAllRead();
    }

    async delete(id) {
        return await NotificationRepo.delete(Number(id));
    }
}
module.exports = new NotificationService();
