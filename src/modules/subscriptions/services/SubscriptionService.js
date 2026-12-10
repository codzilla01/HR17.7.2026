// src/modules/subscriptions/services/SubscriptionService.js
// إدارة الاشتراكات والتراخيص ومتابعة التفعيل (للمسؤول فقط)
const crypto = require('crypto');
const LicenseRepo = require('../../../database/repositories/LicenseRepository');
const ActivationLogRepo = require('../../../database/repositories/ActivationLogRepository');
const SettingsRepo = require('../../../database/repositories/SettingsRepository');
const LicenseVerifier = require('./LicenseVerifier');
const LicenseConfig = require('../../../config/licenseConfig');

// ---------- كتالوج الباقة (الأساسية) ----------
const DEFAULT_PLANS = [
    {
        id: 'free', name: 'الباقة المجانية (Free)', enabled: true, price: 0,
        maxEmployees: 10, storageGB: 1, aiQuota: 20, apiAccess: false, workflowCount: 1,
        modules: ['الموظفون', 'الحضور الأساسي'],
        desc: 'لفرق صغيرة — إدارة حتى 10 موظفين والحضور الأساسي.'
    },
    {
        id: 'starter', name: 'الباقة الأساسية (Starter)', enabled: true, price: 299,
        maxEmployees: 50, storageGB: 10, aiQuota: 100, apiAccess: false, workflowCount: 5,
        modules: ['الموظفون', 'الحضور', 'الإجازات', 'كشوف الرواتب'],
        desc: 'الأنسب للشركات الناشئة — حتى 50 موظفاً وكشوف رواتب وإجازات.'
    },
    {
        id: 'pro', name: 'الباقة الاحترافية (Pro)', enabled: true, price: 899,
        maxEmployees: 250, storageGB: 100, aiQuota: 500, apiAccess: true, workflowCount: 20,
        modules: ['كل وحدات Starter', 'التقييمات', 'Mr.HR AI', 'التقارير المتقدمة', 'التدريب'],
        desc: 'للشركات المتنامية — حتى 250 موظفاً ومساعد Mr.HR الذكي.'
    },
    {
        id: 'enterprise', name: 'باقة المؤسسات (Enterprise)', enabled: true, price: 2499,
        maxEmployees: -1, storageGB: 1000, aiQuota: -1, apiAccess: true, workflowCount: -1,
        modules: ['كل الوحدات', 'API كامل', 'Multi-Branch', 'مدير حساب مخصص', 'SLA 99.9%'],
        desc: 'مؤسسات كبرى — عدد موظفين غير محدود وتكامل API كامل ودعم مخصص.'
    }
];

const STATUS_AR = {
    pending: 'بانتظار التفعيل',
    active: 'نشط',
    suspended: 'موقوف',
    revoked: 'ملغي'
};

class SubscriptionService {
    // ==================== الباقات ====================
    async getPlans() {
        try {
            const saved = await SettingsRepo.getAll();
            if (saved.subscriptionPlans) {
                const overrides = JSON.parse(saved.subscriptionPlans);
                return DEFAULT_PLANS.map((p) => {
                    const o = overrides.find((x) => x.id === p.id);
                    return o ? { ...p, ...o, id: p.id } : { ...p };
                });
            }
        } catch (e) {
            console.error('SubscriptionService.getPlans:', e.message);
        }
        return DEFAULT_PLANS.map((p) => ({ ...p }));
    }

    async savePlans(plans) {
        if (!Array.isArray(plans)) throw new Error('صيغة الباقات غير صحيحة');
        const valid = plans.filter((p) => p && p.id);
        if (!valid.length) throw new Error('لا توجد باقات صالحة للحفظ');
        await SettingsRepo.save({ subscriptionPlans: JSON.stringify(valid) });
        return await this.getPlans();
    }

    // ==================== التراخيص ====================
    async getAll() {
        const licenses = await LicenseRepo.getAll();
        return licenses.map((l) => this._withEffectiveStatus(l));
    }

    async getById(id) {
        const lic = await LicenseRepo.getById(Number(id));
        return lic ? this._withEffectiveStatus(lic) : null;
    }

    // معاينة مفتاح جديد (للعرض في النموذج قبل الإنشاء)
    previewKey() {
        return SubscriptionService.generateKey();
    }

    // توليد مفتاح ترخيص: HRMS-XXXX-XXXX-XXXX-XXXX
    static generateKey() {
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // بلا أحرف ملتبسة
        const pick = () => {
            let s = '';
            while (s.length < 4) {
                s += alphabet[crypto.randomInt(alphabet.length)];
            }
            return s;
        };
        return `HRMS-${pick()}-${pick()}-${pick()}-${pick()}`;
    }

    async createLicense(data = {}) {
        const plan = data.plan || 'starter';
        const durationDays = Number(data.durationDays) || 365;
        const now = new Date();
        const expires = new Date(now.getTime() + durationDays * 86400000);

        // ضمان تفرّد المفتاح
        let key;
        do {
            key = SubscriptionService.generateKey();
        } while (await LicenseRepo.getByKey(key));

        const license = await LicenseRepo.create({
            key,
            company: data.company || 'شركة جديدة',
            email: data.email || null,
            plan,
            status: 'pending',
            issuedAt: now.toISOString().split('T')[0],
            expiresAt: expires.toISOString().split('T')[0],
            maxEmployees: Number(data.maxEmployees) || this._planEmployeeLimit(plan),
            maxDevices: Number(data.maxDevices) || 3,
            devicesUsed: 0,
            lastActivation: null,
            note: data.note || null
        });

        await this._log({
            licenseId: license.id, licenseKey: key, company: license.company,
            action: 'create', device: 'لوحة تحكم المسؤول', result: 'success'
        });
        return this._withEffectiveStatus(license);
    }

    // تفعيل ترخيص (من الواجهة أو من بوابة التفعيل)
    async activate(key, device = null, ip = null) {
        const license = await LicenseRepo.getByKey(String(key || '').trim().toUpperCase());
        if (!license) {
            await this._log({
                licenseKey: String(key || ''), company: '-', action: 'activate',
                device, ip, result: 'failed'
            });
            return { success: false, message: 'مفتاح الترخيص غير موجود' };
        }

        const eff = this._withEffectiveStatus(license);

        if (eff.effectiveStatus === 'revoked') {
            await this._log({ licenseId: license.id, licenseKey: key, company: license.company, action: 'activate', device, ip, result: 'failed' });
            return { success: false, message: 'هذا الترخيص ملغى نهائياً' };
        }
        if (eff.effectiveStatus === 'suspended') {
            await this._log({ licenseId: license.id, licenseKey: key, company: license.company, action: 'activate', device, ip, result: 'failed' });
            return { success: false, message: 'هذا الترخيص موقوف — راجع الإدارة' };
        }
        if (eff.effectiveStatus === 'expired') {
            await this._log({ licenseId: license.id, licenseKey: key, company: license.company, action: 'activate', device, ip, result: 'failed' });
            return { success: false, message: 'انتهت صلاحية الترخيص — جدد الاشتراك' };
        }

        const nowIso = new Date().toISOString();
        const updated = await LicenseRepo.update(license.id, {
            status: 'active',
            devicesUsed: Math.min(license.devicesUsed + 1, license.maxDevices),
            lastActivation: nowIso
        });

        await this._log({ licenseId: license.id, licenseKey: key, company: license.company, action: 'activate', device, ip, result: 'success' });
        return { success: true, message: 'تم التفعيل بنجاح', license: this._withEffectiveStatus(updated) };
    }

    // تغيير الحالة: active | suspended | revoked | pending
    async setStatus(id, status) {
        const allowed = ['pending', 'active', 'suspended', 'revoked'];
        if (!allowed.includes(status)) throw new Error('حالة غير صالحة');

        const license = await LicenseRepo.getById(Number(id));
        if (!license) throw new Error('الترخيص غير موجود');

        const updated = await LicenseRepo.update(license.id, { status });
        const actionMap = { active: 'resume', suspended: 'suspend', revoked: 'revoke', pending: 'pending' };
        await this._log({
            licenseId: license.id, licenseKey: license.key, company: license.company,
            action: actionMap[status] || status, device: 'لوحة تحكم المسؤول', result: 'success'
        });
        return this._withEffectiveStatus(updated);
    }

    // تمديد الصلاحية
    async extend(id, days = 30) {
        const license = await LicenseRepo.getById(Number(id));
        if (!license) throw new Error('الترخيص غير موجود');

        const d = Number(days) || 30;
        const base = new Date(license.expiresAt) > new Date() ? new Date(license.expiresAt) : new Date();
        const newExpiry = new Date(base.getTime() + d * 86400000);

        const updated = await LicenseRepo.update(license.id, {
            expiresAt: newExpiry.toISOString().split('T')[0],
            // إعادة تنشيط الترخيص المنتهي عند التمديد
            ...(license.status === 'pending' ? { status: 'active' } : {})
        });
        await this._log({
            licenseId: license.id, licenseKey: license.key, company: license.company,
            action: 'extend', device: `تمديد ${d} يوم`, result: 'success'
        });
        return this._withEffectiveStatus(updated);
    }

    async deleteLicense(id) {
        const license = await LicenseRepo.getById(Number(id));
        if (!license) throw new Error('الترخيص غير موجود');
        await LicenseRepo.delete(license.id);
        await this._log({
            licenseId: null, licenseKey: license.key, company: license.company,
            action: 'delete', device: 'لوحة تحكم المسؤول', result: 'success'
        });
        return { success: true };
    }

    // تسجيل حدث تفعيل عام (من الواجهة)
    async logEvent(event = {}) {
        return await this._log({
            licenseId: event.licenseId ?? null,
            licenseKey: event.licenseKey || '-',
            company: event.company || '-',
            action: event.action || 'login',
            device: event.device || null,
            ip: event.ip || null,
            result: event.result || 'success'
        });
    }

    // ==================== الإحصائيات والسجل ====================
    async getStats() {
        const licenses = await this.getAll();
        const today = new Date().toISOString().split('T')[0];
        const soon = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

        const stats = {
            total: licenses.length,
            active: licenses.filter((l) => l.effectiveStatus === 'active').length,
            pending: licenses.filter((l) => l.effectiveStatus === 'pending').length,
            suspended: licenses.filter((l) => l.effectiveStatus === 'suspended').length,
            revoked: licenses.filter((l) => l.effectiveStatus === 'revoked').length,
            expired: licenses.filter((l) => l.effectiveStatus === 'expired').length,
            expiringSoon: licenses.filter(
                (l) => l.effectiveStatus === 'active' && l.expiresAt <= soon && l.expiresAt >= today
            ).length
        };
        stats.activationsToday = await ActivationLogRepo.countToday(today);
        return stats;
    }

    async getLogs(limit = 30) {
        return await ActivationLogRepo.getRecent(limit);
    }

    async getState() {
        const [plans, licenses, logs, stats] = await Promise.all([
            this.getPlans(),
            this.getAll(),
            this.getLogs(30),
            this.getStats()
        ]);
        const settings = await SettingsRepo.getAll();
        return {
            plans,
            licenses,
            logs,
            stats,
            currentPlan: settings.subscriptionTier || 'starter',
            companyName: settings.companyName || ''
        };
    }

    // ==================== أدوات داخلية ====================
    _withEffectiveStatus(license) {
        const today = new Date().toISOString().split('T')[0];
        let effectiveStatus = license.status;
        if (license.status === 'active' && license.expiresAt < today) {
            effectiveStatus = 'expired';
        }
        const daysLeft = Math.ceil(
            (new Date(license.expiresAt) - new Date()) / 86400000
        );
        return { ...license, effectiveStatus, daysLeft, statusAr: STATUS_AR[license.status] || license.status };
    }

    _planEmployeeLimit(planId) {
        const p = DEFAULT_PLANS.find((x) => x.id === planId);
        return p ? (p.maxEmployees === -1 ? 999999 : p.maxEmployees) : 50;
    }

    async _log({ licenseId = null, licenseKey = '-', company = '-', action, device = null, ip = null, result = 'success' }) {
        try {
            return await ActivationLogRepo.create({
                licenseId,
                licenseKey,
                company,
                action,
                device,
                ip,
                result,
                createdAt: new Date().toISOString()
            });
        } catch (e) {
            console.error('Activation log error:', e.message);
            return null;
        }
    }

    // ==================== التحقق عن بُعد (خادم التراخيص) ====================

    /**
     * تفعيل الترخيص على هذا الجهاز عبر خادم التحقق.
     * التوقيع يُتحقق محلياً قبل التخزين (ثقة صفرية في الشبكة).
     */
    async activateRemote(licenseKey, serverUrl = null) {
        try {
            const settings = await SettingsRepo.getAll();
            const url = String(serverUrl || settings.licenseServerUrl || '').trim();
            const key = String(licenseKey || settings.licenseKey || '').trim();
            if (!url) return { success: false, message: 'حدد عنوان خادم التراخيص أولاً (مثال: https://licenses.example.com)' };
            if (!key) return { success: false, message: 'أدخل مفتاح الترخيص' };
            if (!LicenseConfig.PUBLIC_KEY) {
                return { success: false, message: 'المفتاح العام غير مُعدّ — أضفه في src/config/licenseConfig.js بعد توليد المفاتيح' };
            }

            const res = await LicenseVerifier.activate({ serverUrl: url, licenseKey: key });
            if (!res.ok || !res.proof) {
                await this._log({ licenseKey: key, action: 'activate_remote', result: 'failed' });
                return { success: false, message: res.message || 'رفض خادم التراخيص التفعيل', error: res.error };
            }

            // التحقق من التوقيع ECDSA قبل قبول التوثيق
            const ev = LicenseVerifier.evaluate({ proof: res.proof, publicKeyPem: LicenseConfig.PUBLIC_KEY, pcId: LicenseVerifier.getPcId() });
            if (!ev.valid) {
                return { success: false, message: 'التوثيق المستلم من الخادم غير صالح — تم رفضه' };
            }

            await SettingsRepo.save({ licenseServerUrl: url, licenseKey: key, licenseProof: res.proof });
            await this._log({ licenseKey: key, action: 'activate_remote', result: 'success' });
            return {
                success: true, message: res.message || 'تم التفعيل على هذا الجهاز',
                license: res.license || null, level: ev.level, pcId: LicenseVerifier.getPcId()
            };
        } catch (err) {
            const net = /insecure_url/.test(String(err.message)) ? 'يجب أن يكون الرابط https (أو http للـ localhost فقط)'
                : /server_url_missing|fetch|abort|ENOTFOUND|ECONN|network/i.test(String(err.message)) ? 'تعذر الاتصال بخادم التراخيص'
                    : 'خطأ في التحقق عن بُعد';
            return { success: false, message: net, error: String(err.message || err) };
        }
    }

    /** التحقق الدوري وتجديد فترة السماح — يعيد حالة البوابة */
    async verifyRemoteGate() {
        try {
            const settings = await SettingsRepo.getAll();
            const url = String(settings.licenseServerUrl || '').trim();
            const key = String(settings.licenseKey || '').trim();
            const proof = String(settings.licenseProof || '').trim();
            if (!url || !key || !proof) {
                return { valid: false, level: 'none', reason: 'not_configured', message: 'التحقق عن بُعد غير مُعدّ — فعّل الترخيص أولاً' };
            }
            if (!LicenseConfig.PUBLIC_KEY) {
                return { valid: false, level: 'none', reason: 'no_public_key', message: 'المفتاح العام غير مُعدّ في التطبيق' };
            }

            const gate = await LicenseVerifier.refreshGate({
                serverUrl: url, licenseKey: key, proof, publicKeyPem: LicenseConfig.PUBLIC_KEY
            });
            // حفظ التوثيق المتجدد (عند نجاح التحقق عبر الإنترنت)
            if (gate.proof && gate.proof !== proof && gate.valid) {
                await SettingsRepo.save({ licenseProof: gate.proof });
            }
            return {
                valid: gate.valid, level: gate.level, reason: gate.reason, message: gate.message,
                online: !!gate.online, pcId: LicenseVerifier.getPcId(), license: gate.license || null
            };
        } catch (err) {
            return { valid: false, level: 'invalid', reason: 'error', message: 'خطأ في التحقق: ' + String(err.message || err) };
        }
    }

    /** حالة التفعيل عن بُعد الحالية (بدون اتصال) */
    async getRemoteState() {
        const settings = await SettingsRepo.getAll();
        const proof = String(settings.licenseProof || '').trim();
        let payload = null;
        if (proof && LicenseConfig.PUBLIC_KEY) {
            payload = LicenseVerifier.verifyProof(proof, LicenseConfig.PUBLIC_KEY);
        }
        return {
            serverUrl: settings.licenseServerUrl || '',
            licenseKey: settings.licenseKey || '',
            hasProof: !!proof,
            pcId: LicenseVerifier.getPcId(),
            payload
        };
    }
}

SubscriptionService.STATUS_AR = STATUS_AR;
module.exports = new SubscriptionService();
