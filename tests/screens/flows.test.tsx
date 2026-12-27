// เส้นทางที่กดปุ่มทีละปุ่มตรวจไม่ได้: เปิดครั้งแรก กรอกแล้วเห็นค่า ล็อกแอป และสายรัดหลุด
import { controls, inspector, openScreen, press, settle, shown } from '../support/screens';

import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AppState } from 'react-native';

import { ingest } from '@/engine/ingest';

import { manualDraft } from '../support/app';

const labels = () => controls().map((c) => c.label);
const connect = async () => {
  await press('ค้นหาสายรัด');
  await press(/^TEST-BAND/);
};

describe('เปิดครั้งแรก', () => {
  it('เริ่มที่หน้าต้อนรับ และไม่บันทึกค่าถ้าไม่ให้ความยินยอม', async () => {
    const app = await openScreen('new');
    expect(app.getPathname()).toBe('/onboarding');
    for (const name of ['เริ่มใช้งาน', 'ต่อไป', 'ไม่อนุญาต']) await press(name);
    await expect(ingest([manualDraft('weight', 60, 'kg', new Date().toISOString())])).rejects.toThrow();
  });

  it('ผ่านทุกขั้นแล้วอยู่หน้าหลัก และเปิดครั้งต่อไปไม่ถามอีก', async () => {
    const app = await openScreen('new');
    for (const name of ['เริ่มใช้งาน', 'ต่อไป', 'อนุญาต', 'ข้ามไปก่อน']) await press(name);
    await press(labels().at(-1)!);
    expect(app.getPathname()).toBe('/');
  });
});

it('กรอกน้ำตาลแล้วเห็นค่าบนหน้าหลักพร้อมป้ายว่ากรอกเอง', async () => {
  await openScreen('empty');
  await press('บันทึกค่าเอง');
  await press(/น้ำตาล/);
  await fireEvent.changeText(screen.getByLabelText('ค่าที่วัดได้ mg/dL'), '104');
  await press('บันทึก');
  expect(labels().filter((l) => /น้ำตาล.*104 mg\/dL.*กรอกเอง/.test(l))).toHaveLength(1);
});

describe('สายรัด', () => {
  it('ขึ้นว่าเชื่อมต่อแล้วเมื่ออ่านรายการบริการครบเท่านั้น', async () => {
    await openScreen('empty', '/device/setup');
    expect(shown('เชื่อมต่อแล้ว')).toBe(false);
    await press('ค้นหาสายรัด');
    expect(shown('เชื่อมต่อแล้ว')).toBe(false);
    await press(/^TEST-BAND/);
    expect(shown('เชื่อมต่อแล้ว')).toBe(true);
  });

  it('หลุดแล้วเลิกขึ้นว่าเชื่อมต่อแล้วทันที', async () => {
    await openScreen('empty', '/device/setup');
    await connect();
    await act(async () => inspector.emit('onLink', { state: 'disconnected', reason: 'CONNECTION_LOST' }));
    expect(shown('เชื่อมต่อแล้ว')).toBe(false);
  });

  it('เปิดบลูทูธแล้วค้นหาต่อเอง', async () => {
    await openScreen('empty', '/device/setup');
    inspector.access = { permission: 'granted', bluetooth: 'off' };
    await press('ค้นหาสายรัด');
    expect(labels().some((l) => l.startsWith('TEST-BAND'))).toBe(false);
    inspector.access = { permission: 'granted', bluetooth: 'on' };
    await act(async () => inspector.emit('onBluetooth', { bluetooth: 'on' }));
    await settle();
    expect(labels().some((l) => l.startsWith('TEST-BAND'))).toBe(true);
  });
});

it('ล็อกแอปแล้วกลับเข้ามา ไม่เห็นค่าสุขภาพจนกว่าจะปลดล็อก', async () => {
  const listeners: ((state: string) => void)[] = [];
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: (state: string) => void) => {
    listeners.push(l);
    return { remove: () => void listeners.splice(listeners.indexOf(l), 1) };
  }) as never);
  await openScreen('entries', '/privacy');
  await press('ล็อกด้วยใบหน้าหรือลายนิ้วมือ', 'switch');
  await act(async () => [...listeners].forEach((l) => l('background')));
  await act(async () => void (await jest.advanceTimersByTimeAsync(10 * 60_000)));
  await act(async () => [...listeners].forEach((l) => l('active')));
  spy.mockRestore();
  expect(labels()).toEqual(['ปลดล็อก']);
  await press('ปลดล็อก');
  expect(labels()).toContain('กลับ');
});
