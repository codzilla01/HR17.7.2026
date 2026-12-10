// src/database/client.js
// =====================================================================
// محرك قاعدة البيانات المدمج (Built-in SQLite Engine)
// ---------------------------------------------------------------------
// يوفر نفس واجهة Prisma Client المستخدمة في جميع المستودعات (Repositories):
//   findMany / findUnique / create / createMany / update / updateMany /
//   delete / deleteMany / count / upsert / aggregate
// مبني على sql.js (WASM) — يعمل دون إنترنت ودون مشاكل توافق ABI داخل Electron.
// المخطط مطابق لـ prisma/schema.prisma (يُطبَّق عبر scripts/db-push.js).
// =====================================================================
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

const DB_PATH = process.env.HRMS_DB_PATH ||
    path.join(__dirname, '../../prisma/hrms_enterprise.db');

// ---------- المخطط (DDL) — مطابق لـ prisma/schema.prisma ----------
const DDL = [
    `CREATE TABLE IF NOT EXISTS "Employee" (
        "id"                   INTEGER PRIMARY KEY AUTOINCREMENT,
        "code"                 TEXT NOT NULL UNIQUE,
        "username"             TEXT,
        "name"                 TEXT NOT NULL,
        "dept"                 TEXT NOT NULL,
        "position"             TEXT NOT NULL,
        "joinDate"             TEXT NOT NULL,
        "phone"                TEXT,
        "email"                TEXT,
        "baseSalary"           REAL NOT NULL DEFAULT 0,
        "allowances"           REAL NOT NULL DEFAULT 0,
        "leaveBalance"         INTEGER NOT NULL DEFAULT 30,
        "usedLeaves"           INTEGER NOT NULL DEFAULT 0,
        "status"               TEXT NOT NULL DEFAULT 'نشط',
        "passwordHash"         TEXT,
        "mustChangeCredentials" INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS "Attendance" (
        "id"       INTEGER PRIMARY KEY AUTOINCREMENT,
        "empId"    INTEGER NOT NULL,
        "date"     TEXT NOT NULL,
        "checkIn"  TEXT NOT NULL,
        "checkOut" TEXT,
        "method"   TEXT NOT NULL,
        "location" TEXT NOT NULL,
        "status"   TEXT NOT NULL DEFAULT 'حاضر'
    )`,
    `CREATE TABLE IF NOT EXISTS "Leave" (
        "id"          INTEGER PRIMARY KEY AUTOINCREMENT,
        "empId"       INTEGER NOT NULL,
        "type"        TEXT NOT NULL,
        "startDate"   TEXT NOT NULL,
        "endDate"     TEXT NOT NULL,
        "days"        INTEGER NOT NULL,
        "reason"      TEXT NOT NULL,
        "status"      TEXT NOT NULL DEFAULT 'معلقة',
        "approver"    TEXT,
        "source"      TEXT NOT NULL,
        "appliedDate" TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS "Performance" (
        "id"           INTEGER PRIMARY KEY AUTOINCREMENT,
        "empId"        INTEGER NOT NULL,
        "quarter"      TEXT NOT NULL,
        "score"        INTEGER NOT NULL,
        "rating"       TEXT NOT NULL,
        "reviewer"     TEXT NOT NULL,
        "strengths"    TEXT,
        "improvements" TEXT,
        "date"         TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS "Request" (
        "id"          INTEGER PRIMARY KEY AUTOINCREMENT,
        "empId"       INTEGER NOT NULL,
        "type"        TEXT NOT NULL,
        "details"     TEXT NOT NULL,
        "date"        TEXT NOT NULL,
        "status"      TEXT NOT NULL DEFAULT 'معلقة',
        "read"        INTEGER NOT NULL DEFAULT 0,
        "source"      TEXT NOT NULL,
        "processedBy" TEXT,
        "processedAt" TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS "Notification" (
        "id"        INTEGER PRIMARY KEY AUTOINCREMENT,
        "message"   TEXT NOT NULL,
        "type"      TEXT NOT NULL DEFAULT 'info',
        "read"      INTEGER NOT NULL DEFAULT 0,
        "createdAt" TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS "Training" (
        "id"          INTEGER PRIMARY KEY AUTOINCREMENT,
        "title"       TEXT NOT NULL,
        "provider"    TEXT NOT NULL,
        "startDate"   TEXT NOT NULL,
        "endDate"     TEXT NOT NULL,
        "enrolled"    TEXT NOT NULL DEFAULT '[]',
        "maxCapacity" INTEGER NOT NULL DEFAULT 20,
        "cost"        REAL NOT NULL DEFAULT 0,
        "status"      TEXT NOT NULL DEFAULT 'مفتوح'
    )`,
    `CREATE TABLE IF NOT EXISTS "Asset" (
        "id"           INTEGER PRIMARY KEY AUTOINCREMENT,
        "name"         TEXT NOT NULL,
        "serialNumber" TEXT NOT NULL UNIQUE,
        "assignedTo"   INTEGER,
        "assignedName" TEXT NOT NULL DEFAULT '-',
        "category"     TEXT NOT NULL,
        "purchaseDate" TEXT NOT NULL,
        "value"        REAL NOT NULL DEFAULT 0,
        "status"       TEXT NOT NULL DEFAULT 'متاح'
    )`,
    `CREATE TABLE IF NOT EXISTS "Setting" (
        "id"    INTEGER PRIMARY KEY AUTOINCREMENT,
        "key"   TEXT NOT NULL UNIQUE,
        "value" TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS "License" (
        "id"             INTEGER PRIMARY KEY AUTOINCREMENT,
        "key"            TEXT NOT NULL UNIQUE,
        "company"        TEXT NOT NULL,
        "email"          TEXT,
        "plan"           TEXT NOT NULL DEFAULT 'starter',
        "status"         TEXT NOT NULL DEFAULT 'pending',
        "issuedAt"       TEXT NOT NULL,
        "expiresAt"      TEXT NOT NULL,
        "maxEmployees"   INTEGER NOT NULL DEFAULT 50,
        "maxDevices"     INTEGER NOT NULL DEFAULT 3,
        "devicesUsed"    INTEGER NOT NULL DEFAULT 0,
        "lastActivation" TEXT,
        "note"           TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS "ActivationLog" (
        "id"         INTEGER PRIMARY KEY AUTOINCREMENT,
        "licenseId"  INTEGER,
        "licenseKey" TEXT NOT NULL,
        "company"    TEXT NOT NULL,
        "action"     TEXT NOT NULL,
        "device"     TEXT,
        "ip"         TEXT,
        "result"     TEXT NOT NULL DEFAULT 'success',
        "createdAt"  TEXT NOT NULL
    )`
];

// أعمدة نوعها منطقي (boolean) — تحويل 0/1 عند القراءة والكتابة
const BOOLEAN_COLUMNS = {
    Employee: ['mustChangeCredentials'],
    Request: ['read'],
    Notification: ['read']
};

// العلاقات (Relations) — للدعم خاصية include
const RELATIONS = {
    Employee: {
        attendances:   { table: 'Attendance',   fk: 'empId', many: true },
        leaves:        { table: 'Leave',        fk: 'empId', many: true },
        performances:  { table: 'Performance',  fk: 'empId', many: true },
        requests:      { table: 'Request',      fk: 'empId', many: true }
    },
    Attendance:  { employee: { table: 'Employee', fk: 'empId', many: false } },
    Leave:       { employee: { table: 'Employee', fk: 'empId', many: false } },
    Performance: { employee: { table: 'Employee', fk: 'empId', many: false } },
    Request:     { employee: { table: 'Employee', fk: 'empId', many: false } }
};

// ---------- تهيئة القاعدة (Singleton) ----------
let _db = null;
let _initPromise = null;

async function getDb() {
    if (_db) return _db;
    if (!_initPromise) {
        _initPromise = (async () => {
            const SQL = await initSqlJs();
            const fileBuffer = fs.existsSync(DB_PATH) ? fs.readFileSync(DB_PATH) : null;
            _db = fileBuffer ? new SQL.Database(fileBuffer) : new SQL.Database();
            ensureSchema(_db);
            persist(_db);
            return _db;
        })();
    }
    return _initPromise;
}

function ensureSchema(db) {
    for (const ddl of DDL) db.run(ddl);

    // ترحيل الأعمدة الجديدة للنسخ القديمة من قاعدة البيانات
    const cols = db.exec(`PRAGMA table_info("Employee")`);
    if (cols.length) {
        // القيم: [cid, name, type, notnull, dflt_value, pk]
        const names = cols[0].values.map((row) => row[1]);
        if (!names.includes('passwordHash')) {
            db.run(`ALTER TABLE "Employee" ADD COLUMN "passwordHash" TEXT`);
        }
        if (!names.includes('username')) {
            db.run(`ALTER TABLE "Employee" ADD COLUMN "username" TEXT`);
            // تعبئة اسم المستخدم من الكود للحسابات القائمة
            db.run(`UPDATE "Employee" SET "username" = "code" WHERE "username" IS NULL`);
        }
        if (!names.includes('mustChangeCredentials')) {
            // الحسابات القائمة قبل هذه الميزة تُلزم بتغيير بيانات الدخول عند أول دخول
            db.run(`ALTER TABLE "Employee" ADD COLUMN "mustChangeCredentials" INTEGER NOT NULL DEFAULT 1`);
        }
    }
    persist(db);
}

function persist(db) {
    try {
        const dir = path.dirname(DB_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
    } catch (e) {
        console.error('DB persist error:', e.message);
    }
}

// ---------- أدوات مساعدة لبناء الاستعلامات ----------
function normalizeValue(v) {
    if (v === undefined || v === null) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v;
}

function buildWhere(where) {
    if (!where) return { sql: '', params: [] };
    const parts = [];
    const params = [];
    for (const [key, value] of Object.entries(where)) {
        if (value === null || value === undefined) {
            parts.push(`"${key}" IS NULL`);
        } else {
            parts.push(`"${key}" = ?`);
            params.push(normalizeValue(value));
        }
    }
    return {
        sql: parts.length ? ' WHERE ' + parts.join(' AND ') : '',
        params
    };
}

function castRow(table, row) {
    if (!row) return row;
    const boolCols = BOOLEAN_COLUMNS[table];
    if (boolCols) {
        for (const col of boolCols) {
            if (col in row) row[col] = row[col] === 1 || row[col] === true;
        }
    }
    return row;
}

function selectRows(db, table, whereSql, params, orderBySql = '', limitSql = '') {
    const sql = `SELECT * FROM "${table}"${whereSql}${orderBySql}${limitSql}`;
    const stmt = db.prepare(sql);
    if (params && params.length) stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(castRow(table, stmt.getAsObject()));
    stmt.free();
    return rows;
}

// ---------- نموذج (Model) يحاكي Prisma Model API ----------
class Model {
    constructor(name) {
        this._name = name;
    }

    async findMany(opts = {}) {
        const db = await getDb();
        const { sql: whereSql, params } = buildWhere(opts.where);

        let orderBySql = '';
        if (opts.orderBy) {
            const entries = Object.entries(opts.orderBy);
            if (entries.length) {
                orderBySql = ' ORDER BY ' + entries
                    .map(([k, dir]) => `"${k}" ${String(dir).toLowerCase() === 'desc' ? 'DESC' : 'ASC'}`)
                    .join(', ');
            }
        }

        let limitSql = '';
        if (opts.take !== undefined) limitSql += ` LIMIT ${Number(opts.take)}`;
        if (opts.skip !== undefined) {
            limitSql += limitSql ? ` OFFSET ${Number(opts.skip)}` : ` LIMIT -1 OFFSET ${Number(opts.skip)}`;
        }

        const rows = selectRows(db, this._name, whereSql, params, orderBySql, limitSql);
        return this._applyInclude(db, rows, opts.include);
    }

    async findUnique(opts = {}) {
        const db = await getDb();
        const { sql: whereSql, params } = buildWhere(opts.where);
        const rows = selectRows(db, this._name, whereSql, params, '', ' LIMIT 1');
        if (!rows.length) return null;
        const [row] = await this._applyInclude(db, rows, opts.include);
        return row;
    }

    async create(opts = {}) {
        const db = await getDb();
        if (opts.data === undefined || opts.data === null) {
            throw new Error(`create يتطلب بنية Prisma الصحيحة: create({ data: { ... } }) — في ${this._name}`);
        }
        const data = opts.data;
        const cols = Object.keys(data).filter((k) => data[k] !== undefined);
        const placeholders = cols.map(() => '?').join(', ');
        const sql = `INSERT INTO "${this._name}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${placeholders})`;
        db.run(sql, cols.map((c) => normalizeValue(data[c])));
        persist(db);

        const idRow = db.exec('SELECT last_insert_rowid() AS id');
        const id = idRow[0].values[0][0];
        return this.findUnique({ where: { id } });
    }

    async createMany(opts = {}) {
        const db = await getDb();
        const rows = opts.data || [];
        for (const data of rows) {
            const cols = Object.keys(data).filter((k) => data[k] !== undefined);
            const sql = `INSERT INTO "${this._name}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
            db.run(sql, cols.map((c) => normalizeValue(data[c])));
        }
        persist(db);
        return { count: rows.length };
    }

    async update(opts = {}) {
        const db = await getDb();
        const { sql: whereSql, params } = buildWhere(opts.where);
        const data = opts.data || {};
        const cols = Object.keys(data).filter((k) => data[k] !== undefined && k !== 'id');
        if (cols.length) {
            const setSql = cols.map((c) => `"${c}" = ?`).join(', ');
            db.run(
                `UPDATE "${this._name}" SET ${setSql}${whereSql}`,
                [...cols.map((c) => normalizeValue(data[c])), ...params]
            );
            persist(db);
        }
        const rows = selectRows(db, this._name, whereSql, params, '', ' LIMIT 1');
        if (!rows.length) throw new Error(`Record to update not found in ${this._name}`);
        return rows[0];
    }

    async updateMany(opts = {}) {
        const db = await getDb();
        const { sql: whereSql, params } = buildWhere(opts.where);
        const data = opts.data || {};
        const cols = Object.keys(data).filter((k) => data[k] !== undefined && k !== 'id');
        if (cols.length) {
            const setSql = cols.map((c) => `"${c}" = ?`).join(', ');
            db.run(
                `UPDATE "${this._name}" SET ${setSql}${whereSql}`,
                [...cols.map((c) => normalizeValue(data[c])), ...params]
            );
            persist(db);
        }
        return { count: db.getRowsModified() };
    }

    async delete(opts = {}) {
        const db = await getDb();
        const { sql: whereSql, params } = buildWhere(opts.where);
        const rows = selectRows(db, this._name, whereSql, params, '', ' LIMIT 1');
        if (!rows.length) throw new Error(`Record to delete not found in ${this._name}`);
        db.run(`DELETE FROM "${this._name}"${whereSql}`, params);
        persist(db);
        return rows[0];
    }

    async deleteMany(opts = {}) {
        const db = await getDb();
        const { sql: whereSql, params } = buildWhere(opts.where);
        db.run(`DELETE FROM "${this._name}"${whereSql}`, params);
        const count = db.getRowsModified();
        persist(db);
        return { count };
    }

    async count(opts = {}) {
        const db = await getDb();
        const { sql: whereSql, params } = buildWhere(opts.where);
        const stmt = db.prepare(`SELECT COUNT(*) AS c FROM "${this._name}"${whereSql}`);
        if (params.length) stmt.bind(params);
        stmt.step();
        const row = stmt.getAsObject();
        stmt.free();
        return row.c;
    }

    async upsert(opts = {}) {
        const db = await getDb();
        const { sql: whereSql, params } = buildWhere(opts.where);
        const existing = selectRows(db, this._name, whereSql, params, '', ' LIMIT 1');
        if (existing.length) {
            const updateData = opts.update || {};
            const cols = Object.keys(updateData).filter((k) => updateData[k] !== undefined && k !== 'id');
            if (cols.length) {
                const setSql = cols.map((c) => `"${c}" = ?`).join(', ');
                db.run(
                    `UPDATE "${this._name}" SET ${setSql}${whereSql}`,
                    [...cols.map((c) => normalizeValue(updateData[c])), ...params]
                );
                persist(db);
                const updated = selectRows(db, this._name, whereSql, params, '', ' LIMIT 1');
                return updated[0];
            }
            return existing[0];
        }
        return await this.create({ data: opts.create });
    }

    // الدعم الحالي: aggregate({ _avg: { column: true } })
    async aggregate(opts = {}) {
        const db = await getDb();
        const { sql: whereSql, params } = buildWhere(opts.where);
        const avgCols = Object.keys((opts && opts._avg) || {});
        if (!avgCols.length) return {};

        const parts = avgCols.map((c) => `AVG("${c}") AS "${c}"`);
        const stmt = db.prepare(`SELECT ${parts.join(', ')} FROM "${this._name}"${whereSql}`);
        if (params.length) stmt.bind(params);
        stmt.step();
        const row = stmt.getAsObject();
        stmt.free();

        const result = { _avg: {} };
        for (const c of avgCols) result._avg[c] = row[c];
        return result;
    }

    // تطبيق العلاقات include
    async _applyInclude(db, rows, include) {
        if (!include || !rows.length) return rows;
        const relations = RELATIONS[this._name] || {};

        for (const [key, enabled] of Object.entries(include)) {
            if (!enabled) continue;
            const rel = relations[key];
            if (!rel) continue;

            if (rel.many) {
                // واحد-الى-كثير: مثل employee.attendances
                for (const row of rows) {
                    const children = selectRows(db, rel.table, ` WHERE "${rel.fk}" = ?`, [row.id]);
                    row[key] = children;
                }
            } else {
                // كثير-الى-واحد: مثل attendance.employee
                for (const row of rows) {
                    const parents = selectRows(db, rel.table, ` WHERE "id" = ?`, [row[rel.fk]]);
                    row[key] = parents[0] || null;
                }
            }
        }
        return rows;
    }
}

// ---------- العميل (Prisma-compatible client) ----------
const prisma = {
    employee: new Model('Employee'),
    attendance: new Model('Attendance'),
    leave: new Model('Leave'),
    performance: new Model('Performance'),
    request: new Model('Request'),
    notification: new Model('Notification'),
    training: new Model('Training'),
    asset: new Model('Asset'),
    setting: new Model('Setting'),
    license: new Model('License'),
    activationLog: new Model('ActivationLog'),

    // توافق مع Prisma Client
    $disconnect: async () => { /* محرك مدمج — لا يوجد اتصال مفتوح */ },
    $initialize: () => getDb(),
    $path: DB_PATH
};

module.exports = prisma;
