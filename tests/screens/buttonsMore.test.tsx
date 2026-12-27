// ทุกปุ่มของหน้าเริ่มใช้งาน ความเป็นส่วนตัว บัญชี และสายรัด รวมสถานะผิดพลาดของการเชื่อมต่อ
import { inspector, pressEverything, testBand, type Scene, type Step } from '../support/screens';

const SEARCH: Step[] = ['ค้นหาสายรัด'];
const FOUND: Step[] = [...SEARCH, /^TEST-BAND/];
const lose = () => inspector.emit('onLink', { state: 'disconnected', reason: 'CONNECTION_LOST' });
const refuse = () => void (inspector.connectError = 'CONNECTION_FAILED');
const noPermission = () => void (inspector.access = { permission: 'blocked', bluetooth: 'on' });
const hasHeartRate = () => void inspector.bands.splice(0, 1, {
  ...testBand, services: [...testBand.services, { uuid: '0000180d-0000-1000-8000-00805f9b34fb', characteristics: [{ uuid: '00002a37-0000-1000-8000-00805f9b34fb', properties: ['notify'] }] }],
});
const beat = () => inspector.emit('onHeartRate', { value: btoa(String.fromCharCode(6, 72)) });
const bluetoothOff = () => void (inspector.access = { permission: 'granted', bluetooth: 'off' });

it.each<[name: string, scene: Scene, url: string, first?: Step[]]>([
  ['เริ่มใช้งาน', 'new', '/'],
  ['ข้อมูลอยู่ในมือถือ', 'new', '/', ['เริ่มใช้งาน']],
  ['ขอความยินยอม', 'new', '/', ['เริ่มใช้งาน', 'ต่อไป']],
  ['ไม่ให้ความยินยอม', 'new', '/', ['เริ่มใช้งาน', 'ต่อไป', 'ไม่อนุญาต']],
  ['บอกเราอีกนิด', 'new', '/', ['เริ่มใช้งาน', 'ต่อไป', 'อนุญาต']],
  ['เลือกแหล่งข้อมูล', 'new', '/', ['เริ่มใช้งาน', 'ต่อไป', 'อนุญาต', 'ข้ามไปก่อน']],
  ['ความเป็นส่วนตัว', 'entries', '/privacy'],
  ['ความยินยอมที่ให้ไว้', 'entries', '/consent/process_health_data'],
  ['บัญชีเมื่อไม่มีคลาวด์', 'empty', '/login'],
  ['อุปกรณ์', 'empty', '/device'],
  ['ก่อนค้นหา', 'empty', '/device/setup'],
  ['กำลังค้นหา', 'empty', '/device/setup', SEARCH],
  ['เลือกสายรัด', 'empty', '/device/setup', [...SEARCH, 'หยุดค้นหา']],
  ['เชื่อมต่อแล้ว', 'empty', '/device/setup', FOUND],
  ['หน้าอุปกรณ์เมื่อเชื่อมแล้ว', 'empty', '/device/setup', [...FOUND, 'เสร็จแล้ว']],
  ['พร้อมวัดชีพจรสด', 'empty', '/device/setup', [hasHeartRate, ...FOUND]],
  ['กำลังวัดชีพจรสด', 'empty', '/device/setup', [hasHeartRate, ...FOUND, 'วัดชีพจรสด', beat, beat]],
  ['สายรัดหลุด', 'empty', '/device/setup', [...FOUND, lose]],
  ['เชื่อมไม่ได้', 'empty', '/device/setup', [refuse, ...FOUND]],
  ['ไม่มีสิทธิ์บลูทูธ', 'empty', '/device/setup', [noPermission, ...SEARCH]],
  ['บลูทูธปิด', 'empty', '/device/setup', [bluetoothOff, ...SEARCH]],
  ['ยังไม่เคยตรวจ', 'empty', '/device/diagnostics'],
  ['ผลตรวจ', 'empty', '/device/setup', [...FOUND, 'ดูผลตรวจ']],
  ['ไม่มีหน้านี้', 'empty', '/no-such-page'],
  // รับเป็น ...row เพราะ Jest เติม done ให้เมื่อแถวมีค่าน้อยกว่าพารามิเตอร์
])('%s: ทุกปุ่มทำงาน', async (...row) => {
  const [, scene, url, first] = row;
  const report = await pressEverything(scene, url, first);
  expect(report).toEqual({ pressed: expect.any(Number), dead: [], nameless: [] });
  expect(report.pressed).toBeGreaterThan(0);
});
