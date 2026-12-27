// ข้อตกลงระหว่าง TypeScript กับ Swift และ Kotlin ของโหมดตรวจสอบ ทุกคำสั่งอ่านอย่างเดียว ยกเว้นการขอรับชีพจรสดจากช่องมาตรฐาน

export type BluetoothState = 'on' | 'off' | 'unsupported' | 'unknown';
/** blocked คือระบบจะไม่ถามซ้ำแล้ว ผู้ใช้ต้องเปิดในการตั้งค่าของมือถือเอง */
export type PermissionState = 'granted' | 'denied' | 'blocked' | 'undetermined';

export interface Access {
  permission: PermissionState;
  bluetooth: BluetoothState;
}

/** รหัสข้อผิดพลาดที่ native ส่งมา ต้องตรงกับ LoopBleError ใน CommandQueue.swift และ CommandQueue.kt */
export type BleErrorCode =
  | 'BLUETOOTH_OFF'
  | 'BLUETOOTH_UNSUPPORTED'
  | 'NO_PERMISSION'
  | 'LOCATION_OFF'
  | 'SCAN_TOO_OFTEN'
  | 'SCAN_FAILED'
  | 'BUSY'
  | 'UNKNOWN_DEVICE'
  | 'CONNECTION_FAILED'
  | 'CONNECTION_LOST'
  | 'NOT_CONNECTED'
  | 'TIMEOUT'
  | 'READ_NOT_ALLOWED'
  | 'READ_FAILED'
  | 'CANCELLED';

/** สิ่งที่เครื่องประกาศออกมา ไม่ส่งข้อมูลผู้ผลิตทั้งก้อน เพราะมี MAC ต่อท้ายรหัสผู้ผลิต */
export interface Advertisement {
  /** รหัสที่มือถือใช้เรียกเครื่องนี้ บน Android คือ MAC จึงห้ามแสดง ห้ามลง log และห้ามส่งออก */
  id: string;
  name: string | null;
  /** null คือเบราว์เซอร์ไม่บอก */
  rssi?: number | null;
  /** null คือเบราว์เซอร์ไม่บอกว่าเครื่องประกาศรหัสใด ต่างจากรายการว่างซึ่งแปลว่าไม่ได้ประกาศ */
  companyIds?: number[] | null;
  serviceUuids: string[];
  /** มีเฉพาะ iOS: แอปอื่นบนมือถือเครื่องนี้ เช่น G Band ต่ออยู่แล้ว จึงไม่ได้มาจากการประกาศ */
  connectedElsewhere?: boolean;
}

export type LinkState = 'connecting' | 'connected' | 'disconnected' | 'waiting';

export interface LinkEvent {
  state: LinkState;
  reason?: BleErrorCode;
  /** รหัสเดิมจากระบบ เช่น 133 ของ Android ใช้ในบันทึกเท่านั้น */
  systemCode?: number;
  /** รอบต่อใหม่ มีเฉพาะระหว่างต่อใหม่เอง */
  round?: number;
  rounds?: number;
  secondsLeft?: number;
}

export type GattProperty = 'read' | 'write' | 'writeWithoutResponse' | 'notify' | 'indicate' | 'broadcast' | 'other';

export interface GattCharacteristic {
  uuid: string;
  properties: GattProperty[];
}

export interface GattService {
  uuid: string;
  characteristics: GattCharacteristic[];
}

export type MajdomoLoopBleEvents = {
  onBluetooth: (event: { bluetooth: BluetoothState }) => void;
  onDevice: (device: Advertisement) => void;
  onScanEnd: (event: { reason: 'finished' | 'stopped' | BleErrorCode }) => void;
  onLink: (event: LinkEvent) => void;
  /** ค่าดิบของช่องชีพจรมาตรฐานเป็น base64 มีในชุดเว็บและ iOS */
  onHeartRate: (event: { value: string }) => void;
};

/** คำสั่งทั้งหมดที่โหมดตรวจสอบทำได้ */
export interface InspectCommands {
  getAccess(): Promise<Access>;
  /** ทำให้ระบบถามสิทธิ์ เรียกเมื่อผู้ใช้กดค้นหาเท่านั้น */
  requestAccess(): Promise<Access>;
  startScan(seconds: number): Promise<void>;
  stopScan(): Promise<void>;
  connect(id: string, seconds: number): Promise<void>;
  /** ต่อเครื่องเดิมเองตามรอบที่กำหนด ผลแต่ละรอบมาทาง onLink */
  reconnect(id: string, delays: number[], seconds: number): Promise<void>;
  stopReconnect(): Promise<void>;
  disconnect(): Promise<void>;
  explore(seconds: number): Promise<GattService[]>;
  /** อ่านค่าหนึ่งช่องที่เปิดให้อ่าน คืนเป็น base64 */
  read(service: string, characteristic: string, seconds: number): Promise<string>;
  /** ความแรงสัญญาณตอนนี้ หน่วย dBm */
  readRssi(seconds: number): Promise<number>;
}

/** ชีพจรสดจากช่องมาตรฐาน 180D/2A37 เท่านั้น มีในชุดเว็บและ iOS ส่วน Kotlin ยังไม่ได้เขียน */
export interface HeartRateCommands {
  startHeartRate(seconds: number): Promise<void>;
  stopHeartRate(): Promise<void>;
}
