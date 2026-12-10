// src/database/repositories/SettingsRepository.js
// إعدادات على هيئة مفتاح/قيمة (Key-Value) داخل جدول Setting
const prisma = require('../client');

const DEFAULTS = {
  companyName: 'شركة التقنية المتقدمة',
  email: 'hr@company.com',
  socialInsurance: '11',
  taxRate: '5',
  workHours: '8',
  workDays: '5',
  zkteco: 'مفعل',
  subscriptionTier: 'starter',
  // حساب المسؤول — يُفرض تغييره عند أول دخول (adminMustChange)
  adminUsername: 'admin',
  adminPasswordHash: '',        // فارغ = لم يُغيَّر بعد (Bootstrap: admin/admin123)
  adminMustChange: 'true',

  // التحقق عن بُعد من التراخيص (خادم التفعيل)
  licenseServerUrl: '',
  licenseKey: '',
  licenseProof: ''
};

class SettingsRepository {
  async getAll() {
    const rows = await prisma.setting.findMany();
    const result = { ...DEFAULTS };
    for (const row of rows) result[row.key] = row.value;
    return result;
  }

  async save(settings) {
    for (const [key, value] of Object.entries(settings)) {
      await prisma.setting.upsert({
        where: { key },
        update: { value: String(value) },
        create: { key, value: String(value) }
      });
    }
    return await this.getAll();
  }
}

module.exports = new SettingsRepository();
