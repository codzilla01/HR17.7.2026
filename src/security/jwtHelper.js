const jwt = require('jsonwebtoken');

// في بيئة الإنتاج الفعلية، يجب نقل هذا المفتاح إلى متغيرات البيئة (.env)
const SECRET_KEY = 'HRMS_ENTERPRISE_SECRET_KEY_2026';

class JwtHelper {
    generateToken(payload, expiresIn = '12h') {
        return jwt.sign(payload, SECRET_KEY, { expiresIn });
    }

    verifyToken(token) {
        try {
            return jwt.verify(token, SECRET_KEY);
        } catch (error) {
            return null;
        }
    }
}

module.exports = new JwtHelper();