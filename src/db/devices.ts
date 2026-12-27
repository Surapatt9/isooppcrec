// อุปกรณ์ที่จับคู่ไว้ ความสามารถของแต่ละเครื่อง และประวัติการเชื่อมต่อ ไม่เก็บ MAC จริง เก็บเฉพาะค่าแฮช
import { newId } from '../engine/ids';
import { toUtc, type IsoUtc } from '../engine/time';
import type { Db } from './open';
import { ownerId } from './profile';

export type CapabilityStatus = 'CONFIRMED' | 'PARTIALLY_SUPPORTED' | 'NOT_SUPPORTED' | 'UNKNOWN' | 'MANUAL_ENTRY';

export interface StoredDevice {
  id: string;
  adapter: string;
  modelName: string | null;
  advertisedName: string | null;
  hardwareIdHash: string;
  firmwareVersion: string | null;
  lastBatteryPercent: number | null;
  pairedAt: IsoUtc;
}

interface DeviceRow {
  id: string; adapter: string; model_name: string | null; advertised_name: string | null; hardware_id_hash: string;
  firmware_version: string | null; last_battery_percent: number | null; paired_at: string;
}

const toDevice = (r: DeviceRow): StoredDevice => ({
  id: r.id, adapter: r.adapter, modelName: r.model_name, advertisedName: r.advertised_name, hardwareIdHash: r.hardware_id_hash,
  firmwareVersion: r.firmware_version, lastBatteryPercent: r.last_battery_percent, pairedAt: r.paired_at,
});

export async function listDevices(db: Db): Promise<StoredDevice[]> {
  return (await db.all<DeviceRow>('SELECT * FROM devices WHERE removed_at IS NULL ORDER BY paired_at DESC')).map(toDevice);
}

/** จำเครื่องนี้ไว้ เครื่องเดิมที่เคยลบจะกลับมาใช้รหัสเดิม ประวัติจึงต่อกัน */
export async function rememberDevice(
  db: Db,
  device: { adapter: string; advertisedName: string | null; modelName?: string | null; hardwareIdHash: string },
): Promise<string> {
  const now = toUtc(Date.now());
  await db.run(
    `INSERT INTO devices (id, user_id, adapter, model_name, advertised_name, hardware_id_hash, paired_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, hardware_id_hash) DO UPDATE SET
       adapter = excluded.adapter, advertised_name = excluded.advertised_name, removed_at = NULL,
       model_name = coalesce(excluded.model_name, model_name)`,
    [newId(), await ownerId(db), device.adapter, device.modelName ?? null, device.advertisedName, device.hardwareIdHash, now],
  );
  return (await db.get<{ id: string }>('SELECT id FROM devices WHERE hardware_id_hash = ?', [device.hardwareIdHash]))!.id;
}

/** สายรัดเครื่องเดิมที่ระบบเรียกด้วยรหัสใหม่ ประวัติและค่าที่บันทึกไว้ยังอยู่กับเครื่องเดิม */
export async function moveDevice(db: Db, id: string, hardwareIdHash: string): Promise<void> {
  await db.run('UPDATE OR IGNORE devices SET hardware_id_hash = ? WHERE id = ?', [hardwareIdHash, id]);
}

export async function updateDevice(db: Db, id: string, change: { firmwareVersion?: string; batteryPercent?: number }): Promise<void> {
  await db.run(
    'UPDATE devices SET firmware_version = coalesce(?, firmware_version), last_battery_percent = coalesce(?, last_battery_percent) WHERE id = ?',
    [change.firmwareVersion ?? null, change.batteryPercent ?? null, id],
  );
}

export async function forgetDevice(db: Db, id: string): Promise<void> {
  await db.run('UPDATE devices SET removed_at = ? WHERE id = ?', [toUtc(Date.now()), id]);
}

export async function readCapabilities(db: Db, deviceId: string): Promise<{ capability: string; status: CapabilityStatus; evidence: string | null }[]> {
  return db.all('SELECT capability, status, evidence FROM device_capabilities WHERE device_id = ? ORDER BY verified_at', [deviceId]);
}

export async function saveCapability(
  db: Db,
  deviceId: string,
  c: { capability: string; status: CapabilityStatus; firmwareVersion?: string; evidence?: string; verifiedAt?: IsoUtc },
): Promise<void> {
  await db.run(
    `INSERT INTO device_capabilities (device_id, user_id, capability, status, firmware_version, evidence, verified_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (device_id, capability, firmware_version) DO UPDATE SET
       status = excluded.status, evidence = excluded.evidence, verified_at = excluded.verified_at`,
    [deviceId, await ownerId(db), c.capability, c.status, c.firmwareVersion ?? 'unknown', c.evidence ?? null, c.verifiedAt ?? null],
  );
}

export async function logConnection(db: Db, deviceId: string, state: string, errorCode: string | null, rssi: number | null): Promise<void> {
  await db.run(
    'INSERT INTO device_connections (id, user_id, device_id, state, error_code, rssi, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [newId(), await ownerId(db), deviceId, state, errorCode, rssi, toUtc(Date.now())],
  );
}

export async function purgeConnections(db: Db, before: IsoUtc): Promise<number> {
  return db.run('DELETE FROM device_connections WHERE occurred_at < ?', [before]);
}
