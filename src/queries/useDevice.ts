// สถานะสายรัดสด เครื่องที่จำไว้ และชนิดข้อมูลที่ยืนยันแล้ว
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { database } from '@/db/open';
import type { StoredDevice } from '@/db/devices';
import { capabilityList, confirmedCount, LOOP_TYPES, type Capability } from '@/devices/capabilities';
import { isConnected, isConnecting } from '@/devices/connectionState';
import { pairedDevices } from '@/devices/deviceManager';
import { CHECKPOINTS } from '@/devices/gattServiceExplorer';
import { engine, type EngineSnapshot } from '@/devices/MajdomoLoopBluetoothEngine';
import { useLive, type Live } from './useLive';

export { signalStrength, SCAN_SECONDS } from '@/devices/deviceScanner';
export type { FoundDevice } from '@/devices/deviceScanner';
export type { Capability, CapabilityStatus } from '@/devices/capabilities';
export type { ProblemCode, Remedy } from '@/devices/connectionErrors';
export { SHOWN_MS } from '@/devices/liveHeartRate';
export type { StoredDevice } from '@/db/devices';

export interface Band extends EngineSnapshot {
  connected: boolean;
  connecting: boolean;
}

export function useBand(): Band {
  const now = useSyncExternalStore(engine.subscribe, engine.get, engine.get);
  return { ...now, connected: isConnected(now.state), connecting: isConnecting(now.state) };
}

/** อ่านสถานะบลูทูธใหม่เมื่อเปิดหน้านี้และเมื่อกลับจากการตั้งค่าของมือถือ ไม่ทำให้ระบบถามสิทธิ์ */
export function useBluetoothAccess(): void {
  useEffect(() => {
    void engine.refreshAccess().catch(() => undefined);
    const back = AppState.addEventListener('change', (state) => {
      if (state === 'active') void engine.refreshAccess().catch(() => undefined);
    });
    return () => back.remove();
  }, []);
}

/** เว็บเปิดการตั้งค่าของเครื่องให้ผู้ใช้ไม่ได้ จึงให้ค้นหาอีกครั้งแทน */
export const canOpenSettings = Platform.OS !== 'web';
/** จำนวนช่องที่เบราว์เซอร์ยอมให้เห็น null คือเห็นทุกช่องอย่างแอปในมือถือ */
export const servicesAsked: number | null = Platform.OS === 'web' ? CHECKPOINTS.filter((c) => c.key !== 'company').length : null;

export const band = {
  search: (everything = false) => engine.search(everything),
  connect: (foundId: string) => engine.connect(foundId),
  reconnect: (paired: Pick<StoredDevice, 'id' | 'advertisedName'>) => engine.reconnect({ id: paired.id, name: paired.advertisedName }),
  cancel: () => engine.cancel(),
  /** ออกจากหน้าค้นหาแล้วไม่สแกนค้างไว้ แต่ไม่ตัดเครื่องที่กำลังเชื่อมหรือเชื่อมแล้ว */
  stopSearch: () => (engine.get().state === 'Scanning' ? engine.cancel() : Promise.resolve()),
  stopRetry: () => engine.stopRetry(),
  forget: (pairedId: string) => engine.forget(pairedId),
  startHeart: engine.startHeart,
  stopHeart: engine.stopHeart,
  openSettings: () => Linking.openSettings(),
};

export const usePairedBands = (): Live<StoredDevice[]> => useLive(['devices'], '', pairedDevices);

export interface Capabilities {
  list: Capability[];
  confirmed: number;
  total: number;
}

export function useCapabilities(pairedId: string | null): Live<Capabilities> {
  return useLive(['devices'], pairedId ?? '', async () => {
    const list = await capabilityList(await database(), pairedId);
    return { list, confirmed: confirmedCount(list), total: Object.keys(LOOP_TYPES).length };
  });
}
