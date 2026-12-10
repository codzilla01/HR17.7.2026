#!/usr/bin/env node
/**
 * 🔑 توليد مفاتيح التوقيع + مفتاح الإدارة لخادم التراخيص HRMS
 *
 * الاستخدام:  node genkeys.js
 *
 * الناتج:
 *   data/private.pem      — المفتاح الخاص (يبقى على الخادم فقط، لا يُرفع لأي مستودع!)
 *   data/admin_key.txt    — مفتاح واجهات الإدارة (Authorization: Bearer ...)
 *   data/public.pem       — المفتاح العام (يُنسخ إلى التطبيق في src/config/licenseConfig.js)
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

const privPath = path.join(dataDir, 'private.pem');
const pubPath = path.join(dataDir, 'public.pem');
const adminPath = path.join(dataDir, 'admin_key.txt');

if (fs.existsSync(privPath)) {
    console.error('⚠️  المفاتيح موجودة بالفعل — احذف data/private.pem أولاً لإعادة التوليد.');
    process.exit(1);
}

const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
fs.writeFileSync(privPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
fs.writeFileSync(pubPath, publicKey.export({ type: 'spki', format: 'pem' }), { mode: 0o644 });

const adminKey = crypto.randomBytes(32).toString('hex');
fs.writeFileSync(adminPath, adminKey + '\n', { mode: 0o600 });

console.log('✅ تم توليد المفاتيح بنجاح:\n');
console.log('   data/private.pem   (خاص — للخادم فقط، صلاحيات 600)');
console.log('   data/public.pem    (عام)');
console.log('   data/admin_key.txt (مفتاح الإدارة)\n');
console.log('───────────────────────────────────────────────');
console.log('📌 انسخ المفتاح العام التالي والصقه في التطبيق:');
console.log('   src/config/licenseConfig.js → PUBLIC_KEY\n');
console.log(fs.readFileSync(pubPath, 'utf8'));
console.log('───────────────────────────────────────────────');
console.log('🔑 مفتاح الإدارة (لواجهات /admin):\n');
console.log('   ' + adminKey + '\n');
console.log('⚠️  احتفظ بهذه القيم في مدير كلمات مرور آمن — لا تُرفع للـ Git.');
