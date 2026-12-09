// src/modules/data/services/DataService.js
// حفظ/استعادة البيانات العامة (مفاتيح صغيرة) في ملف JSON داخل مجلد بيانات التطبيق
const fs = require('fs');
const path = require('path');

class DataService {
    constructor() {
        this._dir = null;
    }

    _resolveDir() {
        if (this._dir) return this._dir;
        let base;
        if (process.versions.electron) {
            // داخل Electron: مجلد بيانات التطبيق الرسمي
            const { app } = require('electron');
            base = app.getPath('userData');
        } else {
            // خارج Electron (سكربتات/اختبارات): مجلد محلي
            base = path.join(process.cwd(), '.hrms-data');
        }
        this._dir = base;
        if (!fs.existsSync(this._dir)) fs.mkdirSync(this._dir, { recursive: true });
        return this._dir;
    }

    _file(key) {
        const safe = String(key).replace(/[^a-zA-Z0-9_-]/g, '_');
        return path.join(this._resolveDir(), `${safe}.json`);
    }

    async save(key, data) {
        fs.writeFileSync(this._file(key), JSON.stringify(data, null, 2), 'utf8');
        return { success: true, key };
    }

    async load(key) {
        const file = this._file(key);
        if (!fs.existsSync(file)) return null;
        try {
            return JSON.parse(fs.readFileSync(file, 'utf8'));
        } catch {
            return null;
        }
    }

    // نسخة احتياطية كاملة لمجلد البيانات
    async backup() {
        const dir = this._resolveDir();
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const dest = path.join(dir, `backup-${stamp}.json`);
        const all = {};
        for (const f of fs.readdirSync(dir)) {
            if (f.endsWith('.json') && !f.startsWith('backup-')) {
                all[f.replace(/\.json$/, '')] = JSON.parse(
                    fs.readFileSync(path.join(dir, f), 'utf8')
                );
            }
        }
        fs.writeFileSync(dest, JSON.stringify(all, null, 2), 'utf8');
        return dest;
    }

    async factoryReset() {
        const dir = this._resolveDir();
        for (const f of fs.readdirSync(dir)) {
            if (f.endsWith('.json') && !f.startsWith('backup-')) {
                fs.unlinkSync(path.join(dir, f));
            }
        }
        return { success: true };
    }
}

module.exports = new DataService();
