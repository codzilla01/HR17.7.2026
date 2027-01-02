'use strict';

function mapLicense(row) {
  if (!row) return null;
  return {
    licenseKey: row.license_key, plan: row.plan, status: row.status,
    seats: row.seats, email: row.email, notes: row.notes,
    expiresAt: row.expires_at, createdAt: row.created_at, lastActivity: row.last_activity,
  };
}

class PostgresLicenseStore {
  constructor(options = {}) {
    const connectionString = options.connectionString || process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is required');
    if (options.pool) {
      this.pool = options.pool;
    } else {
      const { Pool } = require('pg');
      this.pool = new Pool({
        connectionString,
        max: Number(options.max || process.env.PG_POOL_MAX || 10),
        idleTimeoutMillis: Number(process.env.PG_IDLE_TIMEOUT_MS || 30000),
        connectionTimeoutMillis: Number(process.env.PG_CONNECTION_TIMEOUT_MS || 10000),
        ssl: options.ssl,
      });
    }
  }

  async health() { await this.pool.query('SELECT 1'); return true; }

  async getLicense(licenseKey, client = this.pool) {
    const result = await client.query('SELECT * FROM hrms_license.licenses WHERE license_key = $1', [licenseKey]);
    return mapLicense(result.rows[0]);
  }

  async listLicenses() {
    const result = await this.pool.query('SELECT * FROM hrms_license.licenses ORDER BY created_at DESC');
    const licenses = result.rows.map(mapLicense);
    if (!licenses.length) return [];
    const devicesResult = await this.pool.query(
      'SELECT license_key, pc_id FROM hrms_license.activations WHERE license_key = ANY($1::text[])',
      [licenses.map((item) => item.licenseKey)],
    );
    const byKey = new Map();
    for (const row of devicesResult.rows) {
      if (!byKey.has(row.license_key)) byKey.set(row.license_key, []);
      byKey.get(row.license_key).push(row.pc_id);
    }
    return licenses.map((item) => ({ ...item, devices: byKey.get(item.licenseKey) || [] }));
  }

  async createLicense(data) {
    const result = await this.pool.query(
      'INSERT INTO hrms_license.licenses (license_key, plan, status, seats, email, notes, expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
      [data.licenseKey, data.plan, data.status, data.seats, data.email || '', data.notes || '', data.expiresAt],
    );
    return mapLicense(result.rows[0]);
  }

  async updateLicense(licenseKey, patch, client = this.pool) {
    const columns = { status: 'status', seats: 'seats', email: 'email', expiresAt: 'expires_at', lastActivity: 'last_activity' };
    const entries = Object.entries(patch).filter(([key]) => columns[key]);
    if (!entries.length) return this.getLicense(licenseKey, client);
    const values = [licenseKey];
    const assignments = entries.map(([key, value], index) => {
      values.push(value);
      return columns[key] + ' = $' + (index + 2);
    });
    const result = await client.query(
      'UPDATE hrms_license.licenses SET ' + assignments.join(', ') + ' WHERE license_key = $1 RETURNING *',
      values,
    );
    return mapLicense(result.rows[0]);
  }

  async resetActivations(licenseKey, client = this.pool) {
    await client.query('DELETE FROM hrms_license.activations WHERE license_key = $1', [licenseKey]);
  }

  async patchLicense(licenseKey, patch, resetDevices = false, detail = '', ip = null) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const locked = await client.query('SELECT license_key FROM hrms_license.licenses WHERE license_key = $1 FOR UPDATE', [licenseKey]);
      if (!locked.rowCount) { await client.query('ROLLBACK'); return null; }
      const current = await this.getLicense(licenseKey, client);
      if (!current) { await client.query('ROLLBACK'); return null; }
      const updated = await this.updateLicense(licenseKey, patch, client);
      if (resetDevices) await this.resetActivations(licenseKey, client);
      await this.insertEvent(client, licenseKey, '-', 'patch', detail, ip);
      await client.query('COMMIT');
      return updated;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }

  async deactivate(licenseKey, pcId, ip = null) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        'DELETE FROM hrms_license.activations WHERE license_key = $1 AND pc_id = $2', [licenseKey, pcId]);
      await this.insertEvent(client, licenseKey, pcId, 'deactivate', '', ip);
      await client.query('COMMIT');
      return result.rowCount;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }

  async activate(licenseKey, pcId, appVersion, ip) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        'SELECT * FROM hrms_license.licenses WHERE license_key = $1 FOR UPDATE', [licenseKey]);
      const license = mapLicense(result.rows[0]);
      if (!license) {
        await this.insertEvent(client, licenseKey, pcId, 'activate_denied', 'not_found', ip);
        await client.query('COMMIT');
        return { error: 'not_found' };
      }
      if (license.status === 'suspended' || license.status === 'cancelled' ||
          !['active', 'pending', 'expiring'].includes(license.status)) {
        await this.insertEvent(client, licenseKey, pcId, 'activate_denied', license.status, ip);
        await client.query('COMMIT');
        return { error: license.status, license };
      }
      if (license.expiresAt && new Date(license.expiresAt).getTime() < Date.now()) {
        await this.insertEvent(client, licenseKey, pcId, 'activate_denied', 'expired', ip);
        await client.query('COMMIT');
        return { error: 'expired', license };
      }
      const existing = await client.query(
        'SELECT 1 FROM hrms_license.activations WHERE license_key = $1 AND pc_id = $2', [licenseKey, pcId]);
      if (!existing.rowCount) {
        const count = await client.query(
          'SELECT count(*)::int AS count FROM hrms_license.activations WHERE license_key = $1', [licenseKey]);
        if (count.rows[0].count >= license.seats) {
          await this.insertEvent(client, licenseKey, pcId, 'activate_denied', 'seats_full', ip);
          await client.query('COMMIT');
          return { error: 'seats_full', license };
        }
        await client.query(
          'INSERT INTO hrms_license.activations (license_key, pc_id, app_version) VALUES ($1,$2,$3)',
          [licenseKey, pcId, appVersion || '']);
      } else {
        await client.query(
          'UPDATE hrms_license.activations SET last_seen = now(), app_version = $3 WHERE license_key = $1 AND pc_id = $2',
          [licenseKey, pcId, appVersion || '']);
      }
      await client.query(
        "UPDATE hrms_license.licenses SET status = CASE WHEN status = 'pending' THEN 'active' ELSE status END, last_activity = now() WHERE license_key = $1",
        [licenseKey]);
      await this.insertEvent(client, licenseKey, pcId, 'activate', existing.rowCount ? 're-activate' : 'new-device', ip);
      const updated = await this.getLicense(licenseKey, client);
      await client.query('COMMIT');
      return { license: updated, already: Boolean(existing.rowCount) };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }

  async verify(licenseKey, pcId, ip) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        'SELECT * FROM hrms_license.licenses WHERE license_key = $1 FOR UPDATE', [licenseKey]);
      const license = mapLicense(result.rows[0]);
      if (!license) {
        await this.insertEvent(client, licenseKey, pcId, 'verify_denied', 'not_found', ip);
        await client.query('COMMIT');
        return { error: 'not_found' };
      }
      if (license.status === 'suspended' || license.status === 'cancelled' ||
          !['active', 'pending', 'expiring'].includes(license.status)) {
        await this.insertEvent(client, licenseKey, pcId, 'verify_denied', license.status, ip);
        await client.query('COMMIT');
        return { error: license.status, license };
      }
      if (license.expiresAt && new Date(license.expiresAt).getTime() < Date.now()) {
        await this.insertEvent(client, licenseKey, pcId, 'verify_denied', 'expired', ip);
        await client.query('COMMIT');
        return { error: 'expired', license };
      }
      const update = await client.query(
        'UPDATE hrms_license.activations SET last_seen = now() WHERE license_key = $1 AND pc_id = $2',
        [licenseKey, pcId]);
      if (!update.rowCount) {
        await this.insertEvent(client, licenseKey, pcId, 'verify_denied', 'not_activated', ip);
        await client.query('COMMIT');
        return { error: 'not_activated', license };
      }
      await client.query('UPDATE hrms_license.licenses SET last_activity = now() WHERE license_key = $1', [licenseKey]);
      await this.insertEvent(client, licenseKey, pcId, 'verify', 'ok', ip);
      await client.query('COMMIT');
      return { license: { ...license, lastActivity: new Date() } };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }

  async insertEvent(client, licenseKey, pcId, action, detail, ip) {
    const db = client || this.pool;
    await db.query(
      'INSERT INTO hrms_license.events (license_key, pc_id, action, detail, ip) VALUES ($1,$2,$3,$4,$5)',
      [licenseKey || '-', pcId || '-', action, detail || '', ip || null]);
  }

  async listEvents(limit = 100) {
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 100));
    const result = await this.pool.query(
      'SELECT id, license_key AS "licenseKey", pc_id AS "pcId", action, detail, host(ip) AS ip, created_at AS at FROM hrms_license.events ORDER BY id DESC LIMIT $1',
      [safeLimit]);
    return result.rows;
  }

  async close() { await this.pool.end(); }
}

module.exports = { PostgresLicenseStore };
