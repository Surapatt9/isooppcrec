// กุญแจกันซ้ำ: อ่านข้อมูลเดิมกี่ครั้งก็ได้กุญแจเดิม จึงไม่มีรายการซ้ำ
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

import type { Normalized } from './normalize';

export function dedupeKey({ draft, measuredAt }: Normalized): string {
  const d = draft.dedupe;
  const parts = (() => {
    switch (d.kind) {
      case 'slot':
        return ['slot', draft.deviceId, draft.dataType, measuredAt, d.slot];
      case 'ecg':
        return ['ecg', draft.deviceId, measuredAt, d.crc];
      case 'platform':
        return ['platform', draft.sourcePlatform, draft.dataType, d.sourceRecordId];
      case 'manual':
        return ['manual', draft.dataType, d.entryId];
      case 'computed':
        return ['computed', draft.dataType, d.day, d.formulaVersion];
    }
  })();
  // JSON แยกขอบเขตของแต่ละส่วนให้ชัด ค่าที่มีเครื่องหมายคั่นจึงไม่ทำให้กุญแจชนกัน
  return bytesToHex(sha256(utf8ToBytes(JSON.stringify(parts))));
}

/** แฮชของรหัสประจำเครื่อง ใช้แทน MAC จริงทุกที่ที่ต้องเก็บ คำนำหน้าเป็นชื่อเดิมของแอป เปลี่ยนแล้วจะจำเครื่องเดิมไม่ได้ */
export function hardwareHash(identifier: string): string {
  return bytesToHex(sha256(utf8ToBytes(`loop-health:device:${identifier.trim().toUpperCase()}`)));
}
