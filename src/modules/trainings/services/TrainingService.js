const TrainingRepo = require('../../../database/repositories/TrainingRepository');

class TrainingService {
    async getAll() {
        const trainings = await TrainingRepo.getAll();
        // تحويل enrolled من JSON string إلى مصفوفة
        return trainings.map((t) => ({
            ...t,
            enrolled: TrainingService.parseEnrolled(t.enrolled)
        }));
    }

    async saveTraining(data) {
        const payload = {
            title: data.title,
            provider: data.provider || '',
            startDate: data.startDate,
            endDate: data.endDate,
            enrolled: JSON.stringify(data.enrolled || []),
            maxCapacity: Number(data.maxCapacity) || 20,
            cost: Number(data.cost) || 0,
            status: data.status || 'مفتوح'
        };

        if (data.id) {
            const updated = await TrainingRepo.update(Number(data.id), payload);
            return { ...updated, enrolled: data.enrolled || [] };
        }
        const created = await TrainingRepo.create(payload);
        return { ...created, enrolled: data.enrolled || [] };
    }

    // تسجيل موظف في دورة (مع فحص السعة)
    async enroll(trainingId, empId) {
        const training = await TrainingRepo.findById(Number(trainingId));
        if (!training) throw new Error('الدورة غير موجودة');

        const enrolled = TrainingService.parseEnrolled(training.enrolled);
        if (enrolled.includes(Number(empId))) return training;
        if (enrolled.length >= training.maxCapacity) {
            throw new Error('الدورة مكتملة العدد');
        }
        enrolled.push(Number(empId));
        return await TrainingRepo.update(Number(trainingId), {
            enrolled: JSON.stringify(enrolled)
        });
    }

    async deleteTraining(id) {
        return await TrainingRepo.delete(Number(id));
    }

    static parseEnrolled(value) {
        if (Array.isArray(value)) return value;
        try {
            return JSON.parse(value || '[]');
        } catch {
            return [];
        }
    }
}
module.exports = new TrainingService();
