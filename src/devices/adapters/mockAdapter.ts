// อุปกรณ์จำลองสำหรับทดสอบเท่านั้น ทุกค่ามี origin เป็น simulated ซึ่ง ingest และฐานข้อมูลไม่รับ
// scripts/check-release.mjs ค้นหาข้อความ MOCK_MARKERในชุดเผยแพร่ ถ้าพบถือว่าไม่ผ่าน
import type { Access, Advertisement, GattService, MajdomoLoopBleEvents } from '../../../modules/majdomo-loop-ble';
import { toUtc } from '../../engine/time';
import type { InspectDriver } from '../deviceScanner';
import type { DeviceAdapter, LiveValue } from './deviceAdapter';

export const MOCK_MARKER = 'ISOOP-SIMULATED-DEVICE';

type Handlers = { [K in keyof MajdomoLoopBleEvents]: Set<MajdomoLoopBleEvents[K]> };

export interface MockBand extends Omit<Advertisement, 'serviceUuids'> {
  services: GattService[];
  /** ค่าที่อ่านได้ในรูป base64 ตาม UUID ของช่อง */
  values: Record<string, string>;
}

/** ตอบคำสั่งชุดเดียวกับโมดูล native ของโหมดตรวจสอบ ผู้ทดสอบสั่งให้หลุดหรือปิดบลูทูธได้ */
export class MockInspector implements InspectDriver {
  access: Access = { permission: 'granted', bluetooth: 'on' };
  connectError: string | null = null;
  /** คำสั่งที่ถูกเรียก ใช้ตรวจว่าไม่มีคำสั่งเขียน */
  readonly calls: string[] = [];
  private connected: MockBand | null = null;
  private readonly handlers: Handlers = { onBluetooth: new Set(), onDevice: new Set(), onScanEnd: new Set(), onLink: new Set(), onHeartRate: new Set() };

  constructor(readonly bands: MockBand[]) {}

  addListener<K extends keyof MajdomoLoopBleEvents>(event: K, listener: MajdomoLoopBleEvents[K]) {
    const set = this.handlers[event] as Set<MajdomoLoopBleEvents[K]>;
    set.add(listener);
    return { remove: () => void set.delete(listener) };
  }

  emit<K extends keyof MajdomoLoopBleEvents>(event: K, payload: Parameters<MajdomoLoopBleEvents[K]>[0]): void {
    (this.handlers[event] as Set<(p: typeof payload) => void>).forEach((listener) => listener(payload));
  }

  getAccess = async () => this.access;
  requestAccess = async () => this.access;

  async startScan(): Promise<void> {
    this.calls.push('startScan');
    this.bands.forEach(({ services: _services, values: _values, ...ad }) => this.emit('onDevice', { ...ad, serviceUuids: [] }));
  }

  async stopScan(): Promise<void> {
    this.emit('onScanEnd', { reason: 'stopped' });
  }

  async connect(id: string): Promise<void> {
    this.calls.push('connect');
    this.emit('onLink', { state: 'connecting' });
    if (this.connectError) throw Object.assign(new Error(this.connectError), { code: this.connectError });
    this.connected = this.bands.find((b) => b.id === id) ?? null;
    this.emit('onLink', { state: 'connected' });
  }

  async reconnect(_id: string, delays: number[]): Promise<void> {
    this.calls.push('reconnect');
    this.emit('onLink', { state: 'waiting', round: 1, rounds: delays.length, secondsLeft: delays[0]! });
  }

  stopReconnect = async () => {};

  async disconnect(): Promise<void> {
    this.connected = null;
    this.emit('onLink', { state: 'disconnected' });
  }

  async explore(): Promise<GattService[]> {
    this.calls.push('explore');
    return this.connected?.services ?? [];
  }

  async read(_service: string, characteristic: string): Promise<string> {
    this.calls.push(`read ${characteristic}`);
    const value = this.connected?.values[characteristic.slice(4, 8).toUpperCase()];
    if (value === undefined) throw Object.assign(new Error('READ_FAILED'), { code: 'READ_FAILED' });
    return value;
  }

  readRssi = async () => this.connected?.rssi ?? 0;

  async startHeartRate(): Promise<void> {
    this.calls.push('startHeartRate');
  }
  async stopHeartRate(): Promise<void> {
    this.calls.push('stopHeartRate');
  }
}

/** คำสั่ง 7 อย่างแบบจำลอง ใช้ทดสอบว่าระบบไม่รับค่าจำลองเป็นข้อมูลสุขภาพ */
export class MockAdapter implements DeviceAdapter {
  readonly id = 'mock';
  readonly simulated = true;
  private timer: ReturnType<typeof setInterval> | null = null;

  async search(onFound: Parameters<DeviceAdapter['search']>[0]) {
    onFound({ id: MOCK_MARKER, name: 'อุปกรณ์จำลอง', rssi: -50, veepooSignal: false, connectedElsewhere: false });
  }
  async connect() {}
  async disconnect() {
    await this.stopLive();
  }
  async readCapabilities() {
    return ['heart_rate' as const];
  }
  async readHistory(_days: number, onBatch: Parameters<DeviceAdapter['readHistory']>[1]) {
    await onBatch([]);
  }
  async startLive(dataType: LiveValue['dataType'], onValue: (value: LiveValue) => void) {
    this.timer = setInterval(() => onValue({ dataType, value: 70, unit: 'bpm', at: toUtc(Date.now()), origin: 'simulated' }), 1000);
  }
  async stopLive() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
