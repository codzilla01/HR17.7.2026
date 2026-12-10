const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { loadEnv, resolveEnvPath, writeEnvKey } = require('../config/env');

// ------------------------------------------------------------------
// سر التوكنات (JWT Secret):
//   1) يُقرأ من متغير البيئة HRMS_JWT_SECRET (الأولوية الأعلى)
//   2) وإلا من ملف .env بجذر المشروع
//   3) وإن لم يوجد → يُولَّد تلقائياً أول تشغيل ويُحفظ في .env (صلاحية 600)
// ------------------------------------------------------------------
const ENV_KEY = 'HRMS_JWT_SECRET';

function obtainSecret() {
    // 1) متغير بيئة مباشر
    if (process.env[ENV_KEY] && process.env[ENV_KEY].length >= 32) {
        return process.env[ENV_KEY];
    }

    // 2) تحميل ملف .env ثم إعادة القراءة
    loadEnv();
    if (process.env[ENV_KEY] && process.env[ENV_KEY].length >= 32) {
        return process.env[ENV_KEY];
    }

    // 3) توليد أول تشغيل + حفظ ذرّي في .env
    const generated = crypto.randomBytes(48).toString('hex'); // 96 حرف
    writeEnvKey(ENV_KEY, generated);

    // إعادة القراءة بعد الكتابة — حتى يتسق الجميع مع أول قيمة في الملف
    delete process.env[ENV_KEY];
    loadEnv();
    if (process.env[ENV_KEY] && process.env[ENV_KEY].length >= 32) {
        return process.env[ENV_KEY];
    }

    process.env[ENV_KEY] = generated;
    return generated;
}

// تهيئة كسولة عند أول استخدام
let _secret = null;
function getSecret() {
    if (!_secret) _secret = obtainSecret();
    return _secret;
}

class JwtHelper {
    generateToken(payload, expiresIn = '12h') {
        return jwt.sign(payload, getSecret(), { expiresIn });
    }

    verifyToken(token) {
        try {
            return jwt.verify(token, getSecret());
        } catch (error) {
            return null;
        }
    }

    // لأغراض الاختبار والتشخيص
    get secretSource() {
        return {
            fromEnv: !!(process.env[ENV_KEY] && process.env[ENV_KEY].length >= 32),
            envPath: resolveEnvPath()
        };
    }
}

module.exports = new JwtHelper();
module.exports.ENV_KEY = ENV_KEY;
module.exports.obtainSecret = obtainSecret;
