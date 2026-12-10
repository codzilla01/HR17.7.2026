/**
 * ✅ مُتحقق التراخيص عن بُعد — HRMS Pro
 * ---------------------------------------------------------------
 * التصميم:
 *   1) التفعيل مرتبط بالجهاز (pcId مشتق من بصمة الجهاز — غير قابل للنسخ بسهولة)
 *   2) الخادم يوقّع توثيقاً ECDSA P-256 — التطبيق يتحقق بالمفتاح العام المدمج فقط
 *      (لا يمكن تزوير التوثيق حتى لو عُدِّل الملف المحلي أو قاعدة البيانات)
 *   3) فترة سماح (افتراضي 7 أيام): يعمل التطبيق دون إنترنت حتى `g` في التوثيق،
 *      وبعدها يلزم التحقق عبر الإنترنت مرة واحدة لتجديدها.
 */
'use strict';

const crypto = require('crypto');
const os = require('os');
const LicenseConfig = require('../../../config/licenseConfig');

class LicenseVerifier {
    /** معرّف ثابت لكل جهاز (hash لبصمة الجهاز) — يُستبدل عبر HRMS_PC_ID للاختبارات */
    static getPcId() {
        if (process.env.HRMS_PC_ID) return String(process.env.HRMS_PC_ID).trim();
        const nets = os.networkInterfaces();
        const macs = [];
        for (const name of Object.keys(nets)) {
            for (const n of nets[name] || []) {
                if (!n.internal && n.mac && n.mac !== '00:00:00:00:00:00') macs.push(n.mac);
            }
        }
        const fingerprint = [os.hostname(), os.platform(), os.arch(), ...macs.sort()].join('|');
        return crypto.createHash('sha256').update(fingerprint).digest('hex').slice(0, 32);
    }

    /** التحقق من التوقيع وإرجاع الحمولة أو null */
    static verifyProof(proof, publicKeyPem) {
        try {
            if (!proof || typeof proof !== 'string' || !publicKeyPem) return null;
            const parts = proof.split('.');
            if (parts.length !== 2) return null;
            const [payloadB64, sigB64] = parts;
            const ok = crypto.verify(
                'sha256',
                Buffer.from(payloadB64),
                { key: publicKeyPem, dsaEncoding: 'der' },
                Buffer.from(sigB64, 'base64url')
            );
            if (!ok) return null;
            const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
            return payload && typeof payload === 'object' ? payload : null;
        } catch { return null; }
    }

    /**
     * تقييم توثيق محلي (بدون إنترنت).
     * يعيد {valid, level, reason, message, payload}
     *   level: 'full' | 'grace' | 'stale' | 'expired' | 'invalid'
     */
    static evaluate({ proof, publicKeyPem, pcId, now = Date.now(), graceDays = LicenseConfig.GRACE_DAYS }) {
        const payload = LicenseVerifier.verifyProof(proof, publicKeyPem);
        if (!payload) {
            return { valid: false, level: 'invalid', reason: 'invalid_proof', message: 'التوثيق غير صالح أو مُزوَّر' };
        }
        if (pcId && payload.p !== pcId) {
            return { valid: false, level: 'invalid', reason: 'pc_mismatch', message: 'الترخيص مرتبط بجهاز آخر' };
        }
        if (payload.s === 'suspended' || payload.s === 'cancelled' || payload.s === 'pending') {
            return { valid: false, level: 'invalid', reason: payload.s, message: `الترخيص ${payload.s === 'suspended' ? 'موقوف' : payload.s === 'cancelled' ? 'ملغى' : 'غير مفعّل'} — تواصل مع الدعم` };
        }

        const graceUntil = new Date(payload.g).getTime();
        const expiresAt = payload.e ? new Date(payload.e).getTime() : null;

        // انتهاء الترخيص التجاري — لا سماح بعده
        if (expiresAt && now > expiresAt) {
            return { valid: false, level: 'expired', reason: 'expired', message: 'انتهت صلاحية الترخيص — جدد الاشتراك' };
        }

        // التوثيق قديم — يحتاج تحقق عبر الإنترنت
        if (!Number.isFinite(graceUntil) || now > graceUntil) {
            return { valid: false, level: 'stale', reason: 'stale', message: 'يلزم الاتصال بالإنترنت للتحقق من الترخيص' };
        }

        const withinGrace = now > graceUntil - (graceDays * 86400_000 / 2); // النصف الأخير من فترة السماح
        return {
            valid: true,
            level: withinGrace ? 'grace' : 'full',
            reason: 'ok',
            message: withinGrace ? 'الترخيص صالح (وضع دون إنترنت)' : 'الترخيص صالح',
            payload
        };
    }

    /** اتصال عام بالخادم */
    static async callServer(serverUrl, apiPath, body, timeoutMs = LicenseConfig.REQUEST_TIMEOUT_MS) {
        const base = String(serverUrl || '').trim().replace(/\/+$/, '');
        if (!base) throw new Error('server_url_missing');
        // في الإنتاج يُفضَّل https؛ نسمح بـ http فقط للـ localhost (اختبار/تطوير)
        if (!/^https:\/\//i.test(base) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(base)) {
            throw new Error('insecure_url');
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(base + apiPath, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
                signal: controller.signal,
            });
            const json = await res.json().catch(() => ({}));
            return { status: res.status, ...json };
        } finally {
            clearTimeout(timer);
        }
    }

    /** تفعيل الترخيص على هذا الجهاز */
    static async activate({ serverUrl, licenseKey, pcId = LicenseVerifier.getPcId(), appVersion = LicenseConfig.APP_VERSION }) {
        const res = await LicenseVerifier.callServer(serverUrl, '/api/v1/activate', { licenseKey, pcId, appVersion });
        return res;
    }

    /** التحقق الدوري (يجدد فترة السماح) */
    static async verifyRemote({ serverUrl, licenseKey, pcId = LicenseVerifier.getPcId() }) {
        return LicenseVerifier.callServer(serverUrl, '/api/v1/verify', { licenseKey, pcId });
    }

    /** إلغاء تفعيل هذا الجهاز */
    static async deactivate({ serverUrl, licenseKey, pcId = LicenseVerifier.getPcId() }) {
        return LicenseVerifier.callServer(serverUrl, '/api/v1/deactivate', { licenseKey, pcId });
    }

    /**
     * التدفق الكامل: تحقق محلي ← إن لزم (stale/invalid) اتصل بالخادم ← حدّث التوثيق.
     * يعيد {valid, level, message, proof, payload, online}
     */
    static async refreshGate({ serverUrl, licenseKey, proof, publicKeyPem = LicenseConfig.PUBLIC_KEY, pcId = LicenseVerifier.getPcId(), graceDays = LicenseConfig.GRACE_DAYS }) {
        const local = LicenseVerifier.evaluate({ proof, publicKeyPem, pcId, graceDays });
        if (local.valid && local.level === 'full') return { ...local, proof, online: false };

        // محلي غير صالح أو في السماح — حاول التحقق عبر الإنترنت
        try {
            const remote = await LicenseVerifier.verifyRemote({ serverUrl, licenseKey, pcId });
            if (remote.ok && remote.proof) {
                const fresh = LicenseVerifier.evaluate({ proof: remote.proof, publicKeyPem, pcId, graceDays });
                return { ...fresh, proof: remote.proof, online: true, license: remote.license };
            }
            // الخادم رفض — الحالة موثوقة (موقوف/ملغى/منتهي)
            return {
                valid: false, level: remote.error === 'expired' ? 'expired' : 'invalid',
                reason: remote.error || 'rejected', message: remote.message || 'الترخيص غير صالح',
                proof, online: true
            };
        } catch (err) {
            // لا إنترنت — نعتمد التقييم المحلي (stale يعني انتهاء السماح)
            return { ...local, proof, online: false, networkError: String(err.message || err) };
        }
    }
}

module.exports = LicenseVerifier;
