// โหมดตรวจสอบสายรัดในเบราว์เซอร์ด้วย Web Bluetooth มีใน Chrome และ Edge บน Android กับคอมพิวเตอร์ iPhone ไม่มี
// อ่านอย่างเดียวเหมือน native และเบราว์เซอร์ให้เห็นเฉพาะช่องที่ขอไว้ล่วงหน้า จึงใช้เฉพาะ UUID ที่มีในเอกสารของผู้ผลิตหรือเป็นมาตรฐาน
import { openHeartRate } from './heartRateChannel.web';
import type { Access, BleErrorCode, GattProperty, GattService, HeartRateCommands, InspectCommands, LinkEvent, MajdomoLoopBleEvents } from './MajdomoLoopBle.types';

/** ที่มาอยู่ใน DEVICE_INTEGRATION หัวข้อ 2 ต้องตรงกับ CHECKPOINTS ใน src/devices/gattServiceExplorer.ts */
export const ASKED_SERVICES = [
  'f0080001-0451-4000-b000-000000000000', 'f0020001-0451-4000-b000-000000000000', 0xae00, 0x180d, 0x180f, 0x180a,
] as const;
const VEEPOO_COMPANY_ID = 0xf8f8;

type Events = MajdomoLoopBleEvents;
type Listeners = { [K in keyof Events]: Set<Events[K]> };

class LoopBleError extends Error {
  constructor(readonly code: BleErrorCode) {
    super(code);
  }
}

const PROPERTIES: [keyof BluetoothCharacteristicProperties, GattProperty][] = [
  ['read', 'read'], ['write', 'write'], ['writeWithoutResponse', 'writeWithoutResponse'], ['notify', 'notify'], ['indicate', 'indicate'], ['broadcast', 'broadcast'],
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function within<T>(seconds: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new LoopBleError('TIMEOUT')), seconds * 1000);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

const toBase64 = (value: DataView) => btoa(String.fromCharCode(...new Uint8Array(value.buffer, value.byteOffset, value.byteLength)));

class WebInspector implements InspectCommands, HeartRateCommands {
  private readonly listeners: Listeners = { onBluetooth: new Set(), onDevice: new Set(), onScanEnd: new Set(), onLink: new Set(), onHeartRate: new Set() };
  private readonly known = new Map<string, BluetoothDevice>();
  private device: BluetoothDevice | null = null;
  /** เพิ่มทุกครั้งที่เริ่มหรือยกเลิก งานเก่าที่ค้างจะรู้ว่าต้องหยุด */
  private run = 0;
  private everything = false;
  /** ชื่อของสายรัดที่จำไว้ ใช้หาเครื่องเดิมในหน้าต่างของเบราว์เซอร์ */
  private knownName: string | null = null;
  private stopHeart: (() => Promise<void>) | null = null;
  private readonly bluetooth = typeof navigator === 'undefined' ? undefined : navigator.bluetooth;

  /** ผู้ใช้เลือกเครื่องในหน้าต่างของเบราว์เซอร์แล้ว แอปจึงไม่ต้องให้เลือกซ้ำ */
  readonly choosesInSystem = true;

  constructor() {
    this.bluetooth?.addEventListener?.('availabilitychanged', (event) => {
      this.emit('onBluetooth', { bluetooth: (event as Event & { value: boolean }).value ? 'on' : 'off' });
    });
  }

  addListener<K extends keyof Events>(event: K, listener: Events[K]): { remove(): void } {
    this.listeners[event].add(listener);
    return { remove: () => void this.listeners[event].delete(listener) };
  }
  private emit<K extends keyof Events>(event: K, value: Parameters<Events[K]>[0]): void {
    this.listeners[event].forEach((l) => (l as (v: typeof value) => void)(value));
  }
  private link(event: LinkEvent): void {
    this.emit('onLink', event);
  }

  async getAccess(): Promise<Access> {
    if (!this.bluetooth) return { permission: 'granted', bluetooth: 'unsupported' };
    // เบราว์เซอร์ถามตอนเลือกเครื่อง ไม่มีสิทธิ์ที่ให้ไว้ล่วงหน้า
    // บางเบราว์เซอร์ไม่มีคำสั่งนี้
    const on = (await this.bluetooth.getAvailability?.().catch(() => null)) ?? null;
    return { permission: 'granted', bluetooth: on === null ? 'unknown' : on ? 'on' : 'off' };
  }
  async requestAccess(): Promise<Access> {
    const access = await this.getAccess();
    // บางเบราว์เซอร์ไม่บอกสถานะ ให้หน้าต่างเลือกเครื่องเป็นคนบอกแทน
    return access.bluetooth === 'unknown' ? { ...access, bluetooth: 'on' } : access;
  }

  /** ดูเครื่องอื่นใกล้ตัว ใช้เมื่อ LOOP อาจไม่ประกาศรหัส 0xF8F8 */
  showEverything(on: boolean, knownName: string | null): void {
    this.everything = on;
    this.knownName = knownName;
  }
  /** เบราว์เซอร์ส่วนใหญ่ลืมเครื่องที่เคยอนุญาตหลังปิดแอป ผู้ใช้จึงต้องเลือกเครื่องเดิมอีกครั้ง */
  async remembers(id: string): Promise<boolean> {
    return this.find(id).then(() => true, () => false);
  }

  async startScan(): Promise<void> {
    if (!this.bluetooth) throw new LoopBleError('BLUETOOTH_UNSUPPORTED');
    const run = ++this.run;
    const { everything, knownName } = this;
    const optionalServices = [...ASKED_SERVICES];
    // ไม่รอคำตอบ เพราะหน้าต่างเลือกเครื่องเปิดค้างได้นานเท่าที่ผู้ใช้ต้องการ
    void this.bluetooth
      .requestDevice(everything ? { acceptAllDevices: true, optionalServices } : {
        filters: [{ manufacturerData: [{ companyIdentifier: VEEPOO_COMPANY_ID }] }, ...(knownName ? [{ name: knownName }] : [])], optionalServices,
      })
      .then(
        (device) => {
          if (run !== this.run) return;
          this.known.set(device.id, device);
          // เบราว์เซอร์กรองตามรหัสผู้ผลิตให้แล้ว แต่ถ้าดูทุกเครื่องหรือหาด้วยชื่อ จะไม่บอกว่าเครื่องประกาศรหัสใด
          this.emit('onDevice', { id: device.id, name: device.name ?? null, rssi: null, companyIds: everything || (knownName && device.name === knownName) ? null : [VEEPOO_COMPANY_ID], serviceUuids: [] });
          this.emit('onScanEnd', { reason: 'finished' });
        },
        (error: Error) => {
          if (run !== this.run) return;
          // NotFoundError คือผู้ใช้ปิดหน้าต่างหรือไม่มีเครื่องให้เลือก
          const reason = error.name === 'NotFoundError' ? 'finished' : error.name === 'SecurityError' || error.name === 'NotAllowedError' ? 'NO_PERMISSION' : 'SCAN_FAILED';
          this.emit('onScanEnd', { reason });
        },
      );
  }
  async stopScan(): Promise<void> {
    this.run += 1;
    this.emit('onScanEnd', { reason: 'stopped' });
  }

  private async find(id: string): Promise<BluetoothDevice> {
    if (!this.known.has(id)) {
      const bluetooth = this.bluetooth as (Bluetooth & { getDevices?(): Promise<BluetoothDevice[]> }) | undefined;
      for (const device of (await bluetooth?.getDevices?.().catch(() => [])) ?? []) this.known.set(device.id, device);
    }
    const device = this.known.get(id);
    if (!device?.gatt) throw new LoopBleError('UNKNOWN_DEVICE');
    return device;
  }

  private async open(id: string, seconds: number, run: number): Promise<void> {
    const device = await this.find(id);
    try {
      await within(seconds, device.gatt!.connect());
    } catch (error) {
      device.gatt!.disconnect();
      throw error instanceof LoopBleError ? error : new LoopBleError('CONNECTION_FAILED');
    }
    if (run !== this.run) {
      device.gatt!.disconnect();
      throw new LoopBleError('CANCELLED');
    }
    this.device = device;
    device.addEventListener('gattserverdisconnected', () => {
      if (this.device !== device) return;
      this.device = null;
      this.stopHeart = null;
      this.link({ state: 'disconnected', reason: 'CONNECTION_LOST' });
    }, { once: true });
  }

  async connect(id: string, seconds: number): Promise<void> {
    if (this.device) throw new LoopBleError('BUSY');
    const run = ++this.run;
    this.link({ state: 'connecting' });
    await this.open(id, seconds, run);
    this.link({ state: 'connected' });
  }

  async reconnect(id: string, delays: number[], seconds: number): Promise<void> {
    const run = ++this.run;
    const rounds = delays.length;
    let reason: BleErrorCode = 'CONNECTION_FAILED';
    for (const [i, delay] of delays.entries()) {
      for (let secondsLeft = delay; secondsLeft > 0; secondsLeft--) {
        if (run !== this.run) return;
        this.link({ state: 'waiting', round: i + 1, rounds, secondsLeft });
        await sleep(1000);
      }
      if (run !== this.run) return;
      this.link({ state: 'connecting', round: i + 1, rounds });
      try {
        await this.open(id, seconds, run);
        return this.link({ state: 'connected' });
      } catch (error) {
        if (run !== this.run) return;
        reason = (error as LoopBleError).code;
      }
    }
    this.link({ state: 'disconnected', reason });
  }
  async stopReconnect(): Promise<void> {
    this.run += 1;
  }

  async disconnect(): Promise<void> {
    this.run += 1;
    const { device } = this;
    this.device = null;
    this.stopHeart = null;
    device?.gatt?.disconnect();
    if (device) this.link({ state: 'disconnected', reason: 'CANCELLED' });
  }

  private server(): BluetoothRemoteGATTServer {
    const server = this.device?.gatt;
    if (!server?.connected) throw new LoopBleError('NOT_CONNECTED');
    return server;
  }

  async explore(seconds: number): Promise<GattService[]> {
    return within(seconds, (async () => {
      const found: GattService[] = [];
      // ไม่มีช่องที่ขอไว้เลย เบราว์เซอร์ตอบเป็นข้อผิดพลาด ไม่ใช่รายการว่าง
      const none = (error: Error) => {
        if (error.name === 'NotFoundError') return [];
        throw new LoopBleError('CONNECTION_LOST');
      };
      for (const service of await this.server().getPrimaryServices().catch(none)) {
        const characteristics = await service.getCharacteristics().catch(none);
        found.push({
          uuid: service.uuid,
          characteristics: characteristics.map((c) => ({ uuid: c.uuid, properties: PROPERTIES.flatMap(([name, mine]) => (c.properties[name] ? [mine] : [])) })),
        });
      }
      return found;
    })());
  }

  async read(service: string, characteristic: string, seconds: number): Promise<string> {
    return within(seconds, (async () => {
      try {
        const channel = await (await this.server().getPrimaryService(service.toLowerCase())).getCharacteristic(characteristic.toLowerCase());
        return toBase64(await channel.readValue());
      } catch (error) {
        const { name } = error as Error;
        throw error instanceof LoopBleError ? error : new LoopBleError(name === 'SecurityError' || name === 'NotSupportedError' ? 'READ_NOT_ALLOWED' : 'READ_FAILED');
      }
    })());
  }

  async startHeartRate(seconds: number): Promise<void> {
    await this.stopHeartRate();
    const opening = openHeartRate(this.server(), (value) => this.emit('onHeartRate', { value: toBase64(value) }));
    try {
      this.stopHeart = await within(seconds, opening);
    } catch (error) {
      // หมดเวลาแล้วแต่สายรัดเพิ่งตอบ ต้องเลิกรับค่า ไม่ปล่อยค้างไว้
      void opening.then((stop) => stop(), () => undefined);
      throw error instanceof LoopBleError ? error : new LoopBleError('READ_FAILED');
    }
  }
  async stopHeartRate(): Promise<void> {
    const stop = this.stopHeart;
    this.stopHeart = null;
    await stop?.();
  }

  /** เบราว์เซอร์ไม่บอกความแรงสัญญาณของเครื่องที่เชื่อมอยู่ */
  async readRssi(): Promise<number> {
    throw new LoopBleError('READ_FAILED');
  }
}

export default new WebInspector();
