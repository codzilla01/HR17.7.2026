const AssetRepo = require('../../../database/repositories/AssetRepository');

class AssetService {
    async getAll() {
        return await AssetRepo.getAll();
    }

    async saveAsset(data) {
        const payload = {
            name: data.name,
            serialNumber: data.serialNumber,
            assignedTo: data.assignedTo ?? null,
            assignedName: data.assignedName || '-',
            category: data.category || 'عام',
            purchaseDate: data.purchaseDate || new Date().toISOString().split('T')[0],
            value: Number(data.value) || 0,
            status: data.assignedTo ? 'مُسند' : (data.status || 'متاح')
        };

        if (data.id) {
            return await AssetRepo.update(Number(data.id), payload);
        }
        return await AssetRepo.create(payload);
    }

    async assignAsset(id, empId, empName) {
        return await AssetRepo.update(Number(id), {
            assignedTo: empId ? Number(empId) : null,
            assignedName: empName || '-',
            status: empId ? 'مُسند' : 'متاح'
        });
    }

    async deleteAsset(id) {
        return await AssetRepo.delete(Number(id));
    }
}
module.exports = new AssetService();
