const prisma = require('../../../database/client');
const CacheManager = require('../../../utils/cacheManager');

class MrHREngine {
    async processCommand(query) {
        const q = String(query || '').toLowerCase().trim();

        try {
            // تحليل ذكي لطلب متوسط الرواتب (مع كاش لمدة دقيقة)
            if (q.includes('راتب') || q.includes('متوسط')) {
                const cacheKey = 'ai:avg-salary';
                let avg = CacheManager.get(cacheKey);
                if (avg === undefined) {
                    const employees = await prisma.employee.findMany();
                    avg = employees.length
                        ? employees.reduce((acc, curr) => acc + curr.baseSalary, 0) / employees.length
                        : 0;
                    CacheManager.set(cacheKey, avg, 60000);
                }
                return `متوسط الرواتب في الشركة حالياً هو: ${Math.round(avg).toLocaleString('en-US')} ر.س`;
            }

            // تحليل ذكي لأداء الموظفين
            if (q.includes('أفضل أداء') || q.includes('تميز') || q.includes('أداء')) {
                const top = await prisma.performance.findMany({
                    orderBy: { score: 'desc' },
                    take: 1,
                    include: { employee: true }
                });
                if (!top.length) return 'لا توجد بيانات أداء مسجلة حتى الآن.';
                return `الموظف صاحب أفضل أداء هو: ${top[0].employee.name} بنتيجة ${top[0].score}/100`;
            }

            // عدد الموظفين النشطين
            if (q.includes('عدد الموظفين') || q.includes('كم موظف') || q.includes('.headcount')) {
                const total = await prisma.employee.count();
                const active = await prisma.employee.count({ where: { status: 'نشط' } });
                return `إجمالي الموظفين: ${total}، منهم ${active} موظفاً نشطاً حالياً.`;
            }

            // الطلبات المعلقة
            if (q.includes('طلبات معلقة') || q.includes('بانتظار') || q.includes('معلق')) {
                const pendingLeaves = await prisma.leave.count({ where: { status: 'معلقة' } });
                const pendingRequests = await prisma.request.count({ where: { status: 'معلقة' } });
                return `الطلبات المعلقة: ${pendingLeaves} طلب إجازة + ${pendingRequests} طلب موظفين بانتظار المراجعة.`;
            }

            // ملخص عام
            if (q.includes('ملخص') || q.includes('تقرير') || q.includes('summary')) {
                const [emp, leave, perf] = await Promise.all([
                    prisma.employee.count(),
                    prisma.leave.count({ where: { status: 'معلقة' } }),
                    prisma.performance.aggregate({ _avg: { score: true } })
                ]);
                return `📋 ملخص النظام: ${emp} موظف | ${leave} طلب إجازة معلق | متوسط تقييم الأداء ${Math.round(perf._avg.score || 0)}/100`;
            }

            return "أنا مساعدك الذكي Mr.HR، يمكنني مساعدتك في تحليل بيانات الرواتب والأداء. جرب قول: 'ما هو متوسط الرواتب؟' أو 'كم عدد الموظفين؟'";
        } catch (error) {
            console.error('Mr.HR Error:', error);
            return 'عذراً، حدث خطأ أثناء تحليل طلبك. يرجى المحاولة مرة أخرى.';
        }
    }
}
module.exports = new MrHREngine();
