const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const prisma = require('../../database/client');

class ReportService {
    async generateEmployeesExcel() {
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('الموظفين');
        
        sheet.columns = [
            { header: 'الكود', key: 'code' },
            { header: 'الاسم', key: 'name' },
            { header: 'القسم', key: 'dept' },
            { header: 'الراتب الأساسي', key: 'baseSalary' }
        ];

        const employees = await prisma.employee.findMany();
        sheet.addRows(employees);

        const filePath = './exports/employees_report.xlsx';
        await workbook.xlsx.writeFile(filePath);
        return filePath;
    }
}
module.exports = new ReportService();