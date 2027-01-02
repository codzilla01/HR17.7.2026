'use strict';

const { Pool } = require('pg');

function mapLicense(row) {
  if (!row) return null;
  return {
    licenseKey: row.license_key,
    plan: row.plan,
    status: row.status,
    seats: row.seats,
    email: row.email,
    notes: row.notes,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    lastActivity: row.last_activity,
  };
}

function mapActivation(row) {
  return {
    licenseKey: row.license_key,
    pcId: row.pc_id,
    appVersion: row.app_version,
    activatedAt: row.activated_at,
    lastSeen: row.last_seen,
  };
}

class PostgresLicenseStore {
  constructor(options = {}) {
    const connectionString = options.connectionString || process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is required');
    this.pool = options.pool || new Pool({
      connectionString,
      max: Number(options.max || process.env.PG_POOL_MAX || 10),
      idleTimeoutMillis: Number(process.env.PG_IDLE_TIMEOUT_MS || 30000),
      connectionTimeoutMillis: Number(process.env.PG_CONNECTION_TIMEOUT_MS || 10000),
      ssl: options.ssl,
    });
  }

  async health() {
    await this.pool.query('SELECT 1');
    return true;
  }

  async getLicense(licenseKey, client = this.pool) {
    const { rows } = await client.query(
      'SELECT * FROM hrms_license.licenses WHERE license_key = $1',
      [licenseKey],
    );
    return mapLicense(rows[0]);
  }

  async listLicenses() {
    const { rows } = await this.pool.query(
      'SELECT * FROM hrms_license.licenses ORDER BY created_at DESC',
    );
    const licenses = rows.map(mapLicense);
    if (!licenses.length) return [];
    const { rows: devices } = await this.pool.query(
      'SELECT license_key, pc_id FROM hrms_license.activations WHERE license_key = ANY($1::text[])',
      [licenses.map((item) => item.licenseKey)],
    );
    const byKey = new Map();
    for (const row of devices) {
      if (!byKey.has(row.license_key)) byKey.set(row.license_key, []);
      byKey.get(row.license_key).push(row.pc_id);
    }
    return licenses.map((item) => ({ ...item, devices: byKey.get(item.licenseKey) || [] }));
  }

  async createLicense(data) {
    const { rows } = await this.pool.query(
      `INSERT INTO hrms_license.licenses
       (license_key, plan, status, seats, email, notes, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [data.licenseKey, data.plan, data.status, data.seats, data.email || '', data.notes || '', data.expiresAt],
    );
    return mapLicense(rows[0]);
  }

  async updateLicense(licenseKey, patch) {
    const fields = {
      status: 'status', seats: 'seats', email: 'email', expiresAt: 'expires_at',
      lastActivity: 'last_activity',
    };
    const entries = Object.entries(patch).filter(([key]) => fields[key]);
    if (!entries.length) return this.getLicense(licenseKey);
    const values = [licenseKey];
    const sets = entries.map(([key, value], index) => {
      values.push(value);
      return `${fields[key]} = $${index + 2}`;
    });
    const { rows } = await this.pool.query(
      `UPDATE hrms_license.licenses SET ${sets.join(', ')} WHERE license_key = $1 RETURNING *`,
      values,
    );
    return mapLicense(rows[0]);
  }

  async resetActivations(licenseKey) {
    await this.pool.query('DELETE FROM hrms_license.activations WHERE license_key = $1', [licenseKey]);
  }

  async deactivate(licenseKey, pcId) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        'DELETE FROM hrms_license.activations WHERE license_key = $1 AND pc_id = $2',
        [licenseKey, pcId],
      );
      await this.insertEvent(client, licenseKey, pcId, 'deactivate', '', null);
      await client.query('COMMIT');
      return result.rowCount;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async activate(licenseKey, pcId, appVersion, ip) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        'SELECT * FROM hrms_license.licenses WHERE license_key = $1 FOR UPDATE',
        [licenseKey],
      );
      const license = mapLicense(rows[0]);
      if (!license) {
        await this.insertEvent(client, licenseKey, pcId, 'activate_denied', 'not_found', ip);
        await client.query('COMMIT');
        return { error: 'not_found' };
      }
      const existing = await client.query(
        'SELECT 1 FROM hrms_license.activations WHERE license_key = $1 AND pc_id = $2',
        [licenseKey, pcId],
      );
      if (!existing.rowCount) {
        const count = await client.query(
          'SELECT count(*)::int AS count FROM hrms_license.activations WHERE license_key = $1',
          [licenseKey],
        );
        if (count.rows[0].count >= license.seats) {
          await this.insertEvent(client, licenseKey, pcId, 'activate_denied', 'seats_full', ip);
          await client.query('COMMIT');
          return { error: 'seats_full', license };
        }
        await client.query(
          `INSERT INTO hrms_license.activations (license_key, pc_id, app_version)
           VALUES ($1,$2,$3)`,
          [licenseKey, pcId, appVersion || ''],
        );
      } else {
        await client.query(
          `UPDATE hrms_license.activations
           SET last_seen = now(), app_version = $3 WHERE license_key = $1 AND pc_id = $2`,
          [licenseKey, pcId, appVersion || ''],
        );
      }
      await client.query(
        `UPDATE hrms_license.licenses SET
         status = CASE WHEN status = 'pending' THEN 'active' ELSE status END,
         last_activity = now() WHERE license_key = $1`,
        [licenseKey],
      );
      await this.insertEvent(client, licenseKey, pcId, 'activate', existing.rowCount ? 're-activate' : 'new-device', ip);
      const updated = await this.getLicense(licenseKey, client);
      await client.query('COMMIT');
      return { license: updated, already: Boolean(existing.rowCount) };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async verify(licenseKey, pcId, ip) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const license = await this.getLicense(licenseKey, client);
      if (!license) {
        await this.insertEvent(client, licenseKey, pcId, 'verify_denied', 'not_found', ip);
        await client.query('COMMIT');
        return { error: 'not_found' };
      }
      const { rowCount } = await client.query(
        `UPDATE hrms_license.activations SET last_seen = now()
         WHERE license_key = $1 AND pc_id = $2`,
        [licenseKey, pcId],
      );
      if (!rowCount) {
        await this.insertEvent(client, licenseKey, pcId, 'verify_denied', 'not_activated', ip);
        await client.query('COMMIT');
        return { error: 'not_activated', license };
      }
      await client.query(
        'UPDATE hrms_license.licenses SET last_activity = now() WHERE license_key = $1',
        [licenseKey],
      );
      await this.insertEvent(client, licenseKey, pcId, 'verify', 'ok', ip);
      await client.query('COMMIT');
      return { license };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async insertEvent(client, licenseKey, pcId, action, detail, ip) {
    await client.query(
      `INSERT INTO hrms_license.events (license_key, pc_id, action, detail, ip)
       VALUES ($1,$2,$3,$4,$5)`,
      [licenseKey || '-', pcId || '-', action, detail || '', ip || null],
    );
  }

  async listEvents(limit = 100) {
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 100));
    const { rows } = await this.pool.query(
      'SELECT id, license_key AS "licenseKey", pc_id AS "pcId", action, detail, host(ip) AS ip, created_at AS at FROM hrms_license.events ORDER BY id DESC LIMIT $1',
      [safeLimit],
    );
    return rows;
  }

  async close() {
    await this.pool.end();
  }
}

module.exports = { PostgresLicenseStore };
