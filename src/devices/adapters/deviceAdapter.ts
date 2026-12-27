// คำสั่ง 7 อย่างที่อุปกรณ์ทุกยี่ห้อต้องตอบเหมือนกัน เพิ่มยี่ห้อใหม่โดยไม่ต้องแก้หน้าจอหรือฐานข้อมูล
import type { DataType, Draft } from '../../engine/record';
import type { IsoUtc } from '../../engine/time';
import type { LoopType } from '../capabilities';
import type { FoundDevice } from '../deviceScanner';

export interface LiveValue {
  dataType: DataType;
  value: number;
  unit: string;
  at: IsoUtc;
  origin: 'device' | 'simulated';
}

export interface DeviceAdapter {
  readonly id: 'veepoo' | 'heart_rate_profile' | 'mock';
  /** true เฉพาะอุปกรณ์จำลอง หน้าจอติดป้าย "ข้อมูลจำลอง" และ ingest ไม่รับค่า */
  readonly simulated: boolean;
  search(onFound: (device: FoundDevice) => void): Promise<void>;
  connect(id: string): Promise<void>;
  disconnect(): Promise<void>;
  /** สิ่งที่เครื่องบอกว่าทำได้ ยังไม่ใช่ CONFIRMED จนกว่าจะเทียบค่ากับ G Band */
  readCapabilities(): Promise<LoopType[]>;
  /** ส่งข้อมูลย้อนหลังเป็นชุด รอให้บันทึกชุดหนึ่งเสร็จก่อนอ่านชุดต่อไป */
  readHistory(days: number, onBatch: (drafts: Draft[]) => Promise<void>): Promise<void>;
  startLive(dataType: DataType, onValue: (value: LiveValue) => void): Promise<void>;
  stopLive(): Promise<void>;
}
