// สำรวจว่าสายรัดเปิดช่องใดบ้าง อ่านอย่างเดียว ใช้ตอบด่าน 1 และเทียบกับ nRF Connect
import type { GattProperty, GattService } from '../../modules/majdomo-loop-ble';
import type { InspectDriver } from './deviceScanner';

export const EXPLORE_SECONDS = 20;
export const READ_SECONDS = 5;

const SIG_BASE = '-0000-1000-8000-00805F9B34FB';

/** iOS ส่ง UUID มาตรฐานแบบสั้น Android ส่งแบบเต็ม จึงแปลงให้เหมือนกันก่อนเทียบ */
export function shortUuid(uuid: string): string {
  const upper = uuid.toUpperCase();
  return upper.startsWith('0000') && upper.endsWith(SIG_BASE) ? upper.slice(4, 8) : upper;
}

/** จุดตรวจจากเอกสารและโค้ดตัวอย่างของผู้ผลิต ไม่มีค่าใดเดาขึ้นเอง (DEVICE_INTEGRATION หัวข้อ 2) */
export const CHECKPOINTS = [
  { key: 'company', uuid: '0xF8F8' },
  { key: 'veepooWeChat', uuid: 'F0080001-0451-4000-B000-000000000000' },
  { key: 'veepooIos', uuid: 'F0020001-0451-4000-B000-000000000000' },
  { key: 'jieli', uuid: 'AE00' },
  { key: 'heartRate', uuid: '180D' },
  { key: 'battery', uuid: '180F' },
  { key: 'deviceInfo', uuid: '180A' },
] as const;
export type CheckpointKey = (typeof CHECKPOINTS)[number]['key'];

export type DeviceInfo = Partial<Record<'model' | 'manufacturer' | 'firmware' | 'hardware' | 'software', string>> & { battery?: number };

// ช่องมาตรฐานของ Bluetooth SIG ที่ถอดความหมายได้แน่นอน
const TEXT_FIELDS: Record<string, Exclude<keyof DeviceInfo, 'battery'>> = {
  '2A24': 'model', '2A29': 'manufacturer', '2A26': 'firmware', '2A27': 'hardware', '2A28': 'software',
};
const BATTERY = '2A19';
/** เลขประจำเครื่องและ System ID มักมี MAC อยู่ข้างใน จึงไม่อ่าน */
const PRIVATE_FIELDS = ['2A25', '2A23'];

export interface ExploredCharacteristic {
  uuid: string;
  properties: GattProperty[];
  /** ผลการลองอ่าน ไม่เก็บเนื้อหาของช่องที่ไม่รู้ความหมาย เก็บเฉพาะจำนวนไบต์ */
  read: { result: 'ok'; bytes: number } | { result: 'failed' | 'private' } | null;
}
export interface ExploredService {
  uuid: string;
  characteristics: ExploredCharacteristic[];
}

export interface GattReport {
  /** ชื่อที่เครื่องประกาศ */
  name: string | null;
  /** null คือเชื่อมโดยไม่ได้สแกน จึงไม่เห็นสัญญาณโฆษณา */
  companySeen: boolean | null;
  services: ExploredService[];
  info: DeviceInfo;
}

export type GateResult = 'passed' | 'partial' | 'notFound' | 'notChecked';

export function checkpointFound(report: GattReport | null, key: CheckpointKey): boolean | null {
  if (!report) return null;
  if (key === 'company') return report.companySeen;
  const uuid = CHECKPOINTS.find((c) => c.key === key)!.uuid;
  return report.services.some((s) => s.uuid === uuid);
}

/** ด่าน 1 ผ่านเมื่อพบทั้งรหัสผู้ผลิต 0xF8F8 และ service ที่ SDK ใช้ */
export function familyGate(report: GattReport | null): GateResult {
  if (!report) return 'notChecked';
  const company = checkpointFound(report, 'company') === true;
  const service = checkpointFound(report, 'veepooWeChat') === true || checkpointFound(report, 'veepooIos') === true;
  return company && service ? 'passed' : company || service ? 'partial' : 'notFound';
}

const toBytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

export class GattServiceExplorer {
  constructor(private readonly driver: InspectDriver) {}

  async services(): Promise<GattService[]> {
    const found = await this.driver.explore(EXPLORE_SECONDS);
    return found.map((s) => ({
      uuid: shortUuid(s.uuid),
      characteristics: s.characteristics.map((c) => ({ uuid: shortUuid(c.uuid), properties: c.properties })),
    }));
  }

  /** อ่านทุกช่องที่เปิดให้อ่านทีละช่อง ช่องที่อ่านไม่ได้ถูกบันทึกไว้โดยไม่หยุดทั้งชุด */
  async readAll(services: GattService[], keepGoing: () => boolean): Promise<Pick<GattReport, 'services' | 'info'>> {
    const info: DeviceInfo = {};
    const explored: ExploredService[] = [];
    for (const service of services) {
      const characteristics: ExploredCharacteristic[] = [];
      for (const c of service.characteristics) {
        let read: ExploredCharacteristic['read'] = null;
        if (PRIVATE_FIELDS.includes(c.uuid)) read = { result: 'private' };
        else if (c.properties.includes('read') && keepGoing()) read = await this.read(service.uuid, c.uuid, info);
        characteristics.push({ ...c, read });
      }
      explored.push({ uuid: service.uuid, characteristics });
    }
    return { services: explored, info };
  }

  private async read(service: string, uuid: string, info: DeviceInfo): Promise<ExploredCharacteristic['read']> {
    try {
      const bytes = toBytes(await this.driver.read(fullUuid(service), fullUuid(uuid), READ_SECONDS));
      if (uuid === BATTERY && bytes.length === 1 && bytes[0]! <= 100) info.battery = bytes[0];
      const field = TEXT_FIELDS[uuid];
      // บางรุ่นเติมไบต์ 0 ท้ายข้อความ
      const text = field && new TextDecoder().decode(bytes).split(String.fromCharCode(0))[0]!.trim();
      if (field && text) info[field] = text;
      return { result: 'ok', bytes: bytes.length };
    } catch {
      return { result: 'failed' };
    }
  }
}

const fullUuid = (uuid: string) => (uuid.length === 4 ? `0000${uuid}${SIG_BASE}` : uuid);
