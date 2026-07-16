const prisma = require('../../database/client');

class MrHREngine {
    async processCommand(query) {
        const q = query.toLowerCase();

        // تحليل ذكي لطلب متوسط الرواتب
        if (q.includes('راتب') || q.includes('متوسط')) {
            const employees = await prisma.employee.findMany();
            const avg = employees.reduce((acc, curr) => acc + curr.baseSalary, 0) / employees.length;
            return `متوسط الرواتب في الشركة حالياً هو: ${avg.toLocaleString()} ر.س`;
        }

        // تحليل ذكي لأداء الموظفين
        if (q.includes('أفضل أداء') || q.includes('تميز')) {
            const top = await prisma.performance.findMany({
                orderBy: { score: 'desc' },
                take: 1,
                include: { employee: true }
            });
            return `الموظف صاحب أفضل أداء هو: ${top[0].employee.name} بنتيجة ${top[0].score}/100`;
        }

        return "أنا مساعدك الذكي Mr.HR، يمكنني مساعدتك في تحليل بيانات الرواتب والأداء. جرب قول: 'ما هو متوسط الرواتب؟'";
    }
}
module.exports = new MrHREngine();