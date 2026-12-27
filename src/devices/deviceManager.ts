// สายรัดที่จับคู่ไว้ รหัสจริงของเครื่องอยู่ในที่เก็บความลับ (src/db/secrets.ts) ฐานข้อมูลเก็บเฉพาะค่าแฮช
import { notifyChanged } from '../db/changes';
import { forgetDevice, listDevices, logConnection, moveDevice, rememberDevice, updateDevice, type StoredDevice } from '../db/devices';
import { database } from '../db/open';
import { deleteSecret, readSecret, saveSecret } from '../db/secrets';
import { hardwareHash } from '../engine/dedupe';
import type { DeviceInfo } from './gattServiceExplorer';

// ชื่อเดิมก่อนแอปเปลี่ยนชื่อเป็น isoop คงไว้เพื่อให้สายรัดที่จำไว้แล้วยังใช้ได้
const keyOf = (deviceId: string) => `loop-health.band.${deviceId}`;

export async function pairedDevices(): Promise<StoredDevice[]> {
  return listDevices(await database());
}

export async function pair(band: {
  hardwareId: string; name: string | null; info: DeviceInfo;
  /** เบราว์เซอร์ให้รหัสใหม่กับสายรัดเครื่องเดิมทุกครั้งที่เปิดแอป จึงใช้ชื่อที่เครื่องประกาศช่วยจำแทน */
  idsChange?: boolean;
}): Promise<string> {
  const db = await database();
  const hardwareIdHash = hardwareHash(band.hardwareId);
  if (band.idsChange && band.name) {
    const known = await listDevices(db);
    const same = known.filter((d) => d.advertisedName === band.name);
    if (same.length === 1 && !known.some((d) => d.hardwareIdHash === hardwareIdHash)) await moveDevice(db, same[0]!.id, hardwareIdHash);
  }
  const id = await rememberDevice(db, { adapter: 'veepoo', advertisedName: band.name, modelName: band.info.model ?? null, hardwareIdHash });
  await saveSecret(keyOf(id), band.hardwareId);
  await updateDevice(db, id, { firmwareVersion: band.info.firmware, batteryPercent: band.info.battery });
  notifyChanged(['devices']);
  return id;
}

/** null เมื่อย้ายมือถือหรือล้าง Keychain แล้ว ต้องค้นหาใหม่ */
export function hardwareId(deviceId: string): Promise<string | null> {
  return readSecret(keyOf(deviceId));
}

export async function unpair(deviceId: string): Promise<void> {
  await deleteSecret(keyOf(deviceId));
  await forgetDevice(await database(), deviceId);
  notifyChanged(['devices']);
}

export async function noteConnection(deviceId: string, state: string, errorCode: string | null, rssi: number | null): Promise<void> {
  await logConnection(await database(), deviceId, state, errorCode, rssi);
}
