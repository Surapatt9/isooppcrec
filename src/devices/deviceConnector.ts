// เชื่อม ยกเลิก กันการเชื่อมซ้อน และกำหนดรอบต่อใหม่ ตัวนับเวลาอยู่ฝั่ง native
import type { InspectDriver } from './deviceScanner';

export const CONNECT_SECONDS = 15;
/** วินาทีก่อนต่อใหม่แต่ละรอบ ครบแล้วหยุดรอผู้ใช้ */
export const RETRY_DELAYS = [5, 15, 60];

export class DeviceConnector {
  private pending: Promise<void> | null = null;

  constructor(private readonly driver: InspectDriver) {}

  /** กดซ้ำระหว่างกำลังเชื่อมจะได้ผลของครั้งแรก ไม่เปิดการเชื่อมต่อที่สอง */
  connect(id: string): Promise<void> {
    this.pending ??= this.driver.connect(id, CONNECT_SECONDS).finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  retry(id: string): Promise<void> {
    return this.driver.reconnect(id, RETRY_DELAYS, CONNECT_SECONDS);
  }

  stopRetry(): Promise<void> {
    return this.driver.stopReconnect();
  }

  disconnect(): Promise<void> {
    return this.driver.disconnect();
  }
}
