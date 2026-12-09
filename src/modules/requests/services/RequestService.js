const RequestRepo = require('../../../database/repositories/RequestRepository');
const prisma = require('../../../database/client');

class RequestService {
    async getAll() {
        return await RequestRepo.getAll();
    }

    async getEmployeeRequests(empId) {
        return await RequestRepo.findByEmpId(Number(empId));
    }

    async addRequest(data) {
        const request = await RequestRepo.create({
            empId: Number(data.empId),
            type: data.type || 'طلب عام',
            details: data.details || '',
            date: data.date || new Date().toISOString().split('T')[0],
            status: 'معلقة',
            read: false,
            source: data.source || 'بوابة الموظفين'
        });

        await prisma.notification.create({
            data: {
                message: `📥 طلب جديد (${request.type}) بانتظار المراجعة`,
                type: 'request',
                read: false,
                createdAt: new Date().toISOString()
            }
        });

        return request;
    }

    async updateRequestStatus(id, status, processedBy = null) {
        return await RequestRepo.update(Number(id), {
            status,
            read: true,
            processedBy,
            processedAt: new Date().toISOString()
        });
    }

    async markRead(id) {
        return await RequestRepo.markRead(Number(id));
    }

    async deleteRequest(id) {
        return await RequestRepo.delete(Number(id));
    }
}
module.exports = new RequestService();
