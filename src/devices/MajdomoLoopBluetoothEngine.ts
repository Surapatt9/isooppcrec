// ทางเข้าเดียวของงานบลูทูธ: อ่านว่าสายรัดมีช่องใด และรับชีพจรสดจากช่องมาตรฐาน ยังไม่มี SDK ของผู้ผลิตในชุดนี้
import native, { type Access, type LinkEvent } from '../../modules/majdomo-loop-ble';
import { newId } from '../engine/ids';
import { requireConsent } from '../privacy/consents';
import { safeLog, type LogDetail } from '../privacy/safeLog';
import { errorCode, explain, problem, type Problem } from './connectionErrors';
import { canMove, isConnected, isConnecting, move, type ConnectionState } from './connectionState';
import { DeviceConnector, RETRY_DELAYS } from './deviceConnector';
import { hardwareId, noteConnection, pair, unpair } from './deviceManager';
import { DeviceScanner, type FoundDevice, type InspectDriver } from './deviceScanner';
import { familyGate, GattServiceExplorer, type DeviceInfo, type GattReport } from './gattServiceExplorer';
import { sendsHeartRate } from './heartRate';
import { LiveHeartRate, NO_HEART, type LiveHeart } from './liveHeartRate';

export interface CurrentDevice {
  /** รหัสในฐานข้อมูล มีเมื่อพบหลักฐานว่าเป็นตระกูล Veepoo แล้วเท่านั้น */
  pairedId: string | null;
  name: string | null;
  rssi: number | null;
  info: DeviceInfo;
}

export interface EngineSnapshot {
  state: ConnectionState;
  /** null คือยังไม่ได้เปิดโหมดใด */
  mode: 'inspect' | null;
  permission: Access['permission'] | null;
  bluetooth: Access['bluetooth'] | null;
  found: readonly FoundDevice[];
  /** กำลังแสดงทุกเครื่องรอบตัว ไม่ใช่เฉพาะตระกูล Veepoo */
  everything: boolean;
  device: CurrentDevice | null;
  problem: Problem | null;
  /** secondsLeft เป็น null ระหว่างที่รอบนั้นกำลังต่อ */
  retry: { round: number; rounds: number; secondsLeft: number | null } | null;
  /** ชีพจรสด มีค่าเฉพาะระหว่างที่เชื่อมต่ออยู่จริง */
  heart: LiveHeart;
  /** true เฉพาะอุปกรณ์จำลองในชุดของนักพัฒนา */
  simulated: boolean;
}

const START: EngineSnapshot = {
  state: 'Idle', mode: null, permission: null, bluetooth: null, found: [], everything: false,
  device: null, problem: null, retry: null, heart: NO_HEART, simulated: false,
};

export class MajdomoLoopBluetoothEngine {
  private snapshot: EngineSnapshot = START;
  private readonly listeners = new Set<() => void>();
  private driver: InspectDriver | null = null;
  private scanner!: DeviceScanner;
  private connector!: DeviceConnector;
  private explorer!: GattServiceExplorer;
  private live: LiveHeartRate | null = null;
  private subscriptions: { remove(): void }[] = [];

  private hardware: string | null = null;
  private companySeen: boolean | null = null;
  /** เพิ่มทุกครั้งที่เริ่มหรือยกเลิก งานเก่าที่ยังค้างจะรู้ว่าต้องหยุด */
  private run = 0;
  private sessionId = newId();
  private searchWhenOn = false;
  /** สายรัดที่จำไว้ซึ่งผู้ใช้กำลังเลือกใหม่ในหน้าต่างของเบราว์เซอร์ */
  private expected: { id: string; name: string | null } | null = null;

  constructor(driver: InspectDriver | null, simulated = false) {
    this.use(driver, simulated);
  }

  /** เปลี่ยนตัวตอบคำสั่ง ใช้กับอุปกรณ์จำลองในการทดสอบเท่านั้น */
  use(driver: InspectDriver | null, simulated: boolean): void {
    this.subscriptions.forEach((s) => s.remove());
    this.subscriptions = [];
    this.driver = driver;
    this.live = driver && new LiveHeartRate(driver, (heart) => this.set({ heart }));
    this.snapshot = { ...START, simulated };
    if (!driver) return;
    this.scanner = new DeviceScanner(driver);
    this.connector = new DeviceConnector(driver);
    this.explorer = new GattServiceExplorer(driver);
    this.subscriptions = [
      driver.addListener('onDevice', (ad) => {
        const found = this.snapshot.state === 'Scanning' ? this.scanner.add(ad) : null;
        if (found) this.set({ found });
      }),
      driver.addListener('onScanEnd', ({ reason }) => this.scanEnded(reason)),
      driver.addListener('onLink', (event) => this.linkChanged(event)),
      driver.addListener('onBluetooth', ({ bluetooth }) => this.bluetoothChanged(bluetooth)),
      ...(driver.startHeartRate ? [driver.addListener('onHeartRate', ({ value }) => this.live?.receive(value))] : []),
    ];
  }

  get = (): EngineSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** รหัสของการตรวจครั้งล่าสุด ใช้แยกบันทึกเป็นชุด */
  get session(): string {
    return this.sessionId;
  }

  /** อ่านสิทธิ์และสถานะบลูทูธโดยไม่ทำให้ระบบถามผู้ใช้ */
  async refreshAccess(): Promise<void> {
    if (this.driver) this.set(await this.driver.getAccess());
  }

  /** ในเบราว์เซอร์แสดงทุกเครื่องเสมอ เพราะผู้ใช้เลือกเองและแอปไม่เห็นเครื่องที่ถูกกรองออก ยกเว้นตอนหาเครื่องเดิมด้วยชื่อ */
  async search(all = false, expected: { id: string; name: string | null } | null = null): Promise<void> {
    if (!this.driver) return this.set({ problem: problem('notInBuild') });
    if (this.snapshot.state !== 'Idle') await this.cancel();
    const everything = all || (this.driver.choosesInSystem === true && !expected?.name);
    const run = ++this.run;
    this.expected = expected;
    this.sessionId = newId();
    this.set({ found: [], everything, device: null, problem: null });
    try {
      const access = await this.driver.requestAccess();
      if (run !== this.run) return;
      this.set(access);
      if (access.permission !== 'granted') return this.fail(problem('noPermission'), 'NO_PERMISSION');
      if (access.bluetooth !== 'on') {
        this.searchWhenOn = access.bluetooth === 'off';
        return this.fail(explain(access.bluetooth === 'unsupported' ? 'BLUETOOTH_UNSUPPORTED' : 'BLUETOOTH_OFF'), access.bluetooth);
      }
      this.go('Scanning');
      this.log('scan', 'SCAN_STARTED');
      await this.scanner.start(everything, expected?.name);
    } catch (error) {
      if (run === this.run) this.fail(explain(error), errorCode(error));
    }
  }

  async connect(foundId: string): Promise<void> {
    const found = this.scanner?.find(foundId);
    if (!found || isConnecting(this.snapshot.state)) return;
    this.companySeen = found.veepooSignal;
    const { expected } = this;
    const pairedId = expected && found.name !== null && found.name === expected.name ? expected.id : null;
    this.set({ device: { pairedId, name: found.name, rssi: found.rssi, info: {} } });
    await this.open(found.id);
  }

  /** ต่อสายรัดที่จำไว้โดยไม่ต้องค้นหาใหม่ */
  async reconnect(paired: { id: string; name: string | null }): Promise<void> {
    if (!this.driver) return this.set({ problem: problem('notInBuild') });
    if (isConnecting(this.snapshot.state) || isConnected(this.snapshot.state)) return;
    const id = await hardwareId(paired.id);
    // ต้องเปิดหน้าต่างเลือกเครื่องทันทีหลังการกด ไม่เช่นนั้นเบราว์เซอร์ไม่ยอมเปิด
    if (this.driver.remembers && !(id && (await this.driver.remembers(id)))) return this.search(false, paired);
    if (!id) return this.set({ problem: problem('mustSearchAgain') });
    const access = await this.driver.requestAccess();
    this.set(access);
    if (access.permission !== 'granted') return this.set({ problem: problem('noPermission') });
    if (access.bluetooth !== 'on') return this.set({ problem: problem('bluetoothOff') });
    // ไม่ได้สแกน จึงไม่รู้ว่าครั้งนี้เครื่องประกาศรหัสผู้ผลิตหรือไม่
    this.companySeen = null;
    this.sessionId = newId();
    this.set({ device: { pairedId: paired.id, name: paired.name, rssi: null, info: {} } });
    await this.open(id);
  }

  /** ยกเลิกสิ่งที่ทำอยู่ทุกอย่าง: ค้นหา เชื่อม ต่อใหม่ หรือการเชื่อมต่อที่เปิดอยู่ */
  async cancel(): Promise<void> {
    this.run += 1;
    this.searchWhenOn = false;
    const { state } = this.snapshot;
    this.live?.closed(true);
    if (state !== 'Idle') this.go('Idle', { problem: null, retry: null });
    if (!this.driver) return;
    await (state === 'Scanning' ? this.scanner.stop() : this.connector.disconnect());
  }

  /** หยุดต่อใหม่เอง แต่ยังอยู่หน้าเดิมเพื่อให้ผู้ใช้กดต่อเองได้ */
  async stopRetry(): Promise<void> {
    this.run += 1;
    this.live?.closed(true);
    if (this.snapshot.state === 'Connecting') this.go('Lost');
    this.set({ retry: null });
    await this.connector?.disconnect();
  }

  startHeart = async (): Promise<void> => {
    if (isConnected(this.snapshot.state)) await this.live?.start();
  };
  stopHeart = async (): Promise<void> => {
    await this.live?.stop();
  };

  async forget(pairedId: string): Promise<void> {
    if (this.snapshot.device?.pairedId === pairedId) {
      await this.cancel();
      this.set({ device: null });
    }
    await unpair(pairedId);
  }

  /** SDK ของผู้ผลิตติดต่อเซิร์ฟเวอร์ของเขาเองได้ จึงต้องมีความยินยอมก่อนเสมอ ตัว SDK จะเพิ่มหลังผ่านด่าน 1–3 */
  async openVendorSdk(): Promise<never> {
    await requireConsent('vendor_sdk_server');
    throw new Error('vendor_sdk_not_in_build');
  }

  private async open(id: string): Promise<void> {
    const run = ++this.run;
    this.hardware = id;
    this.go('Connecting', { mode: 'inspect', problem: null, retry: null });
    try {
      await this.connector.connect(id);
      if (run === this.run) await this.inspect(run);
    } catch (error) {
      if (run !== this.run || !isConnecting(this.snapshot.state)) return;
      this.go('Lost', { problem: explain(error) }, { reason: errorCode(error) });
      await this.connector.disconnect();
    }
  }

  /** ยืนยันว่าเป็นตระกูล Veepoo แล้วอ่านรายการช่องทั้งหมด จึงถือว่าเชื่อมต่อแล้ว */
  private async inspect(run: number): Promise<void> {
    const stale = () => run !== this.run;
    this.go('Verifying');
    const services = await this.explorer.services();
    if (stale()) return;
    this.go('ReadingCapabilities');
    const read = await this.explorer.readAll(services, () => !stale());
    const rssi = await this.driver!.readRssi(5).catch(() => null);
    if (stale()) return;

    const device = this.snapshot.device!;
    const report: GattReport = { name: device.name, companySeen: this.companySeen, ...read };
    this.log('gatt', 'GATT_READ', { report });
    // จำเฉพาะเครื่องที่มีหลักฐานว่าเป็นตระกูลเดียวกัน หูฟังหรือเครื่องอื่นที่เลือกผิดจะไม่ถูกจำ
    const known = device.pairedId !== null || ['passed', 'partial'].includes(familyGate(report));
    const pairedId = known && !this.snapshot.simulated ? await pair({ hardwareId: this.hardware!, name: device.name, info: read.info, idsChange: this.driver?.choosesInSystem }) : null;
    if (stale()) return;
    this.go('Ready', { device: { ...device, pairedId, info: read.info, rssi: rssi ?? device.rssi }, retry: null });
    this.live?.opened(sendsHeartRate(services), { deviceId: pairedId, firmware: read.info.firmware ?? null });
  }

  private scanEnded(reason: string): void {
    if (this.snapshot.state !== 'Scanning') return;
    if (reason === 'finished') {
      this.log('scan', 'SCAN_FINISHED', { count: this.snapshot.found.length });
      const [chosen] = this.snapshot.found;
      this.go('Idle', { problem: chosen ? null : problem('notFound') });
      if (chosen && this.driver?.choosesInSystem) void this.connect(chosen.id);
    } else if (reason !== 'stopped') {
      this.fail(explain(reason), reason);
    }
  }

  private linkChanged(event: LinkEvent): void {
    const { state } = this.snapshot;
    if (event.state === 'waiting') {
      if (state === 'Connecting') this.go('Lost');
      if (this.snapshot.state === 'Lost') {
        this.set({ retry: { round: event.round!, rounds: event.rounds!, secondsLeft: event.secondsLeft! }, problem: problem('lost') });
      }
      return;
    }
    if (event.state === 'connecting' && state === 'Lost' && event.round) {
      return this.go('Connecting', { retry: { round: event.round, rounds: event.rounds!, secondsLeft: null } });
    }
    if (event.state === 'connected' && state === 'Connecting' && this.snapshot.retry) {
      const run = ++this.run;
      this.companySeen = null;
      this.inspect(run).catch((error) => {
        if (run === this.run && isConnecting(this.snapshot.state)) this.go('Lost', { retry: null, problem: explain(error) });
      });
      return;
    }
    if (event.state === 'disconnected') this.disconnected(event);
  }

  private disconnected(event: LinkEvent): void {
    const { state, retry } = this.snapshot;
    // ต่อใหม่ครบทุกรอบแล้ว
    if (retry) {
      if (state === 'Connecting') this.go('Lost');
      this.live?.closed(true);
      return this.set({ retry: null, problem: explain(event.reason) });
    }
    // หลุดหลังเชื่อมสำเร็จ ส่วนการเชื่อมครั้งแรกที่ไม่สำเร็จ open() จัดการเอง
    const wasOpen = isConnected(state) || state === 'Verifying' || state === 'ReadingCapabilities';
    if (!wasOpen || !event.reason || event.reason === 'CANCELLED') return;
    this.run += 1;
    this.live?.closed(false);
    this.go('Lost', { problem: explain(event.reason) }, { reason: event.reason, systemCode: event.systemCode });
    if (event.reason === 'CONNECTION_LOST' && this.hardware) {
      this.set({ retry: { round: 1, rounds: RETRY_DELAYS.length, secondsLeft: RETRY_DELAYS[0]! } });
      void this.connector.retry(this.hardware);
    }
  }

  private bluetoothChanged(bluetooth: Access['bluetooth']): void {
    this.set({ bluetooth });
    if (bluetooth !== 'on') return;
    if (this.snapshot.problem?.code === 'bluetoothOff') this.set({ problem: null });
    if (this.searchWhenOn) {
      this.searchWhenOn = false;
      void this.search(this.snapshot.everything);
    } else if (this.snapshot.state === 'Lost' && this.hardware) {
      void this.connector.retry(this.hardware);
    }
  }

  private fail(cause: Problem, reason: string | null): void {
    this.log('error', 'FAILED', { reason });
    if (this.snapshot.state !== 'Idle') this.go('Idle');
    this.set({ problem: cause });
  }

  private go(to: ConnectionState, change: Partial<EngineSnapshot> = {}, detail: LogDetail = {}): void {
    const from = this.snapshot.state;
    if (from === to) return this.set(change);
    // เหตุการณ์จากบลูทูธมาช้าหรือสลับลำดับได้ จึงไม่ทำตามแต่ต้องเห็นในบันทึก
    if (!canMove(from, to)) return this.log('error', 'BAD_TRANSITION', { from, to });
    this.set({ ...change, state: move(from, to), mode: to === 'Idle' ? null : 'inspect' });
    this.log('connection', 'STATE', { from, to, ...detail });
    const { device } = this.snapshot;
    if (device?.pairedId) void noteConnection(device.pairedId, to, (detail.reason as string) ?? null, device.rssi).catch(() => {});
  }

  /** การเขียนบันทึกล้มเหลวต้องไม่ทำให้การเชื่อมต่อล้มตาม */
  private log(kind: 'connection' | 'scan' | 'gatt' | 'error', code: string, detail: LogDetail = {}): void {
    void safeLog(this.sessionId, kind, code, detail).catch(() => {});
  }

  private set(change: Partial<EngineSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }
}

export const engine = new MajdomoLoopBluetoothEngine(native);
