const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const prisma = require('../../../database/client');

const EXPORT_DIR = path.join(process.cwd(), 'exports');

function ensureExportDir() {
    if (!fs.existsSync(EXPORT_DIR)) fs.mkdirSync(EXPORT_DIR, { recursive: true });
}

class ReportService {
    async generateEmployeesExcel() {
        ensureExportDir();
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('الموظفين');

        sheet.columns = [
            { header: 'الكود', key: 'code', width: 12 },
            { header: 'الاسم', key: 'name', width: 24 },
            { header: 'القسم', key: 'dept', width: 20 },
            { header: 'المنصب', key: 'position', width: 24 },
            { header: 'تاريخ التعيين', key: 'joinDate', width: 14 },
            { header: 'الراتب الأساسي', key: 'baseSalary', width: 16 },
            { header: 'البدلات', key: 'allowances', width: 12 },
            { header: 'الحالة', key: 'status', width: 10 }
        ];

        // تنسيق رأس الجدول
        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        sheet.getRow(1).fill = {
            type: 'pattern', pattern: 'solid',
            fgColor: { argb: 'FF2563EB' }
        };

        const employees = await prisma.employee.findMany({ orderBy: { id: 'asc' } });
        sheet.addRows(employees);

        const filePath = path.join(EXPORT_DIR, 'employees_report.xlsx');
        await workbook.xlsx.writeFile(filePath);
        return filePath;
    }

    // تقرير الرواتب (Payroll) بصيغة Excel
    async generatePayrollExcel(monthLabel = '') {
        ensureExportDir();
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('الرواتب');

        sheet.columns = [
            { header: 'الكود', key: 'code', width: 12 },
            { header: 'الاسم', key: 'name', width: 24 },
            { header: 'القسم', key: 'dept', width: 20 },
            { header: 'الأساسي', key: 'baseSalary', width: 14 },
            { header: 'البدلات', key: 'allowances', width: 12 },
            { header: 'الإجمالي', key: 'total', width: 14 }
        ];
        sheet.getRow(1).font = { bold: true };

        const employees = await prisma.employee.findMany({ orderBy: { id: 'asc' } });
        sheet.addRows(employees.map((e) => ({
            ...e,
            total: e.baseSalary + (e.allowances || 0)
        })));

        const safeMonth = monthLabel.replace(/[^\w؀-ۿ-]/g, '_');
        const filePath = path.join(EXPORT_DIR, `payroll_report${safeMonth ? '_' + safeMonth : ''}.xlsx`);
        await workbook.xlsx.writeFile(filePath);
        return filePath;
    }

    // تقرير PDF عام (قائمة الموظفين)
    async generateEmployeesPDF() {
        ensureExportDir();
        const employees = await prisma.employee.findMany({ orderBy: { id: 'asc' } });
        const filePath = path.join(EXPORT_DIR, 'employees_report.pdf');

        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({ size: 'A4', layout: 'landscape', rtl: true });
            const stream = fs.createWriteStream(filePath);
            doc.on('error', reject);
            stream.on('error', reject);
            stream.on('finish', () => resolve(filePath));
            doc.pipe(stream);

            doc.fontSize(20).text('تقرير الموظفين', { align: 'center' });
            doc.moveDown();

            const cols = [40, 110, 260, 400, 540, 680];
            doc.fontSize(12).font('Helvetica-Bold');
            ['الكود', 'الاسم', 'القسم', 'المنصب', 'الراتب'].forEach((h, i) => {
                doc.text(h, cols[i], doc.y, { width: 130, align: 'right' });
            });
            doc.moveDown(0.5);
            doc.font('Helvetica');

            for (const e of employees) {
                if (doc.y > 500) doc.addPage();
                doc.text(String(e.code), cols[0], doc.y, { width: 130, align: 'right' });
                doc.text(String(e.name), cols[1], doc.y, { width: 140, align: 'right' });
                doc.text(String(e.dept), cols[2], doc.y, { width: 130, align: 'right' });
                doc.text(String(e.position), cols[3], doc.y, { width: 130, align: 'right' });
                doc.text(String(e.baseSalary), cols[4], doc.y, { width: 130, align: 'right' });
                doc.moveDown(0.3);
            }

            doc.end();
        });
    }
}
module.exports = new ReportService();
