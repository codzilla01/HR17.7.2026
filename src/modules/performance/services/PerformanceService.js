const PerformanceRepo = require('../../../database/repositories/PerformanceRepository');
const EmployeeRepo = require('../../../database/repositories/EmployeeRepository');

class PerformanceService {
    async getAll() {
        return await PerformanceRepo.getAll();
    }

    async getEmployeePerformances(empId) {
        return await PerformanceRepo.findByEmpId(Number(empId));
    }

    async addPerformance(data) {
        return await PerformanceRepo.create({
            empId: Number(data.empId),
            quarter: data.quarter,
            score: Number(data.score),
            rating: data.rating || PerformanceService.ratingFromScore(data.score),
            reviewer: data.reviewer || 'الإدارة',
            strengths: data.strengths || null,
            improvements: data.improvements || null,
            date: data.date || new Date().toISOString().split('T')[0]
        });
    }

    async deletePerformance(id) {
        return await PerformanceRepo.delete(Number(id));
    }

    static ratingFromScore(score) {
        const s = Number(score);
        if (s >= 90) return 'ممتاز';
        if (s >= 80) return 'جيد جداً';
        if (s >= 70) return 'جيد';
        if (s >= 50) return 'مقبول';
        return 'ضعيف';
    }

    // أفضل موظف أداءً + متوسط الشركة
    async getSummary() {
        const [all, top] = await Promise.all([
            PerformanceRepo.getAll(),
            PerformanceRepo.getTopPerformer()
        ]);
        const avg = all.length
            ? Math.round(all.reduce((acc, p) => acc + p.score, 0) / all.length)
            : 0;
        return { average: avg, top, total: all.length };
    }
}
module.exports = new PerformanceService();
