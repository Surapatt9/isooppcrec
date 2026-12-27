// เปิดทั้งแอปในการทดสอบ ใช้ฐานข้อมูลเข้ารหัสจริง แทนเฉพาะส่วนที่มีในมือถือเท่านั้น
import fs from 'fs';

import { act, cleanup, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useRef } from 'react';
import { Linking, View } from 'react-native';

import { saveProfile } from '@/db/profile';
import { closeDatabase, database } from '@/db/open';
import { writeState } from '@/db/localState';
import { MockInspector } from '@/devices/adapters/mockAdapter';
import { engine } from '@/devices/MajdomoLoopBluetoothEngine';
import { ingest } from '@/engine/ingest';
import { grantConsent } from '@/privacy/consents';
import { restartApp } from '@/queries/useStartup';

import { freshInstall, manualDraft } from './app';
import { TEST_ROOT } from './files';
import { items } from './secureStore';

/** สิ่งที่แอปสั่งมือถือ เช่น เปิดหน้าแชร์หรือหน้าตั้งค่า ใช้ตรวจว่าปุ่มทำงานแม้หน้าจอไม่เปลี่ยน */
export const phoneCalls: string[] = [];

const uuid = (short: string) => `0000${short}-0000-1000-8000-00805f9b34fb`;
export const testBand = {
  id: 'a', name: 'TEST-BAND', rssi: -52, companyIds: [0xf8f8],
  services: [
    { uuid: uuid('180a'), characteristics: [{ uuid: uuid('2a24'), properties: ['read' as const] }] },
    { uuid: uuid('180f'), characteristics: [{ uuid: uuid('2a19'), properties: ['read' as const, 'notify' as const] }] },
    { uuid: 'f0080001-0451-4000-b000-000000000000', characteristics: [{ uuid: 'f0080002-0451-4000-b000-000000000000', properties: ['notify' as const] }] },
  ],
  values: { '2A24': btoa('TEST'), '2A19': btoa(String.fromCharCode(64)) },
};
export const inspector = new MockInspector([testBand]);

jest.mock('@shopify/react-native-skia', () => {
  const { View: Box } = jest.requireActual('react-native');
  const nothing = () => null;
  return { Canvas: ({ children, style }: { children?: React.ReactNode; style?: object }) => <Box style={style}>{children}</Box>, Path: nothing, Rect: nothing, Circle: nothing, RoundedRect: nothing, Group: nothing };
});
// การลากนิ้วบนกราฟทดสอบใน Jest ไม่ได้ กราฟมีคำสั่งเลื่อนทีละจุดของโปรแกรมอ่านหน้าจอให้ทดสอบแทน
jest.mock('react-native-gesture-handler', () => {
  const gesture = () => ({});
  return { GestureHandlerRootView: jest.requireActual('react-native').View, GestureDetector: ({ children }: { children: React.ReactNode }) => children, usePanGesture: gesture, useTapGesture: gesture, useSimultaneousGestures: gesture };
});
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null], isLoaded: () => true }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => undefined }));
jest.mock('expo-screen-capture', () => ({ enableAppSwitcherProtectionAsync: async () => undefined, disableAppSwitcherProtectionAsync: async () => undefined, preventScreenCaptureAsync: async () => undefined, allowScreenCaptureAsync: async () => undefined }));
jest.mock('expo-local-authentication', () => ({ SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 }, getEnrolledLevelAsync: async () => 3, authenticateAsync: async () => ({ success: true }) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: async () => jest.requireActual('./screens').phoneCalls.push('share') }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: async () => { jest.requireActual('./screens').phoneCalls.push('pickFile'); return { canceled: true, assets: null }; } }));

// ครั้งแรกต้องโหลดทั้งแอป
jest.setTimeout(60_000);

const entering = { duration: () => entering, easing: () => undefined };
jest.spyOn(Linking, 'openSettings').mockImplementation(async () => void phoneCalls.push('openSettings'));
jest.spyOn(Linking, 'openURL').mockImplementation(async () => void phoneCalls.push('openURL'));

// ชุดแทน Reanimated ที่มากับแพ็กเกจเปิดใน Jest ไม่ได้ ค่าที่เคลื่อนไหวจึงไปถึงปลายทางทันที
Object.assign(jest.requireMock('react-native-reanimated'), {
  __esModule: true,
  default: { View },
  useReducedMotion: () => true,
  useSharedValue: (first: unknown) => useRef({ value: first, get() { return this.value; }, set(next: unknown) { this.value = next; } }).current,
  useAnimatedStyle: (style: () => object) => style(),
  withTiming: (to: unknown) => to,
  withRepeat: (to: unknown) => to,
  cancelAnimation: () => undefined,
  Easing: { bezier: () => undefined },
  FadeIn: entering, FadeOut: entering, SlideInDown: entering,
});

export type Scene = 'new' | 'empty' | 'entries';

/** สิ่งที่ผู้ใช้กรอกเอง ครบทุกแบบฟอร์มของ Phase 3 */
async function typeIn(): Promise<void> {
  const ago = (days: number, hours = 0) => new Date(Date.now() - days * 86_400_000 - hours * 3_600_000).toISOString();
  await saveProfile(await database(), { displayName: 'ผู้ทดสอบ', sex: 'female', birthYear: 1992, heightCm: 163 });
  for (let d = 1; d <= 12; d++) {
    await ingest([
      manualDraft('weight', 60 + d / 10, 'kg', ago(d)),
      manualDraft('body_fat', 25, '%', ago(d)),
      manualDraft('blood_glucose', 90 + d, 'mg/dL', ago(d), { details: { meal_context: 'fasting', specimen: 'capillary_blood' } }),
      manualDraft('blood_glucose', 120 + d, 'mg/dL', ago(d, 2), { details: { meal_context: 'after_meal', specimen: 'capillary_blood' } }),
      manualDraft('blood_pressure', null, 'mmHg', ago(d), { details: { systolic: 118, diastolic: 76, method: 'cuff' } }),
      manualDraft('workout', 30, 'min', ago(d, 3), { end: { utc: ago(d, 2.5) }, details: { sport: 'walking', duration_seconds: 1800 } as never }),
      manualDraft('sleep_session', 420, 'min', ago(d, 12), { end: { utc: ago(d, 5) }, details: { asleep_minutes: null, awake_minutes: null, has_stages: false, source_quality_score: null } }),
    ]);
  }
}

/** รอให้งานอ่านเขียนฐานข้อมูลและการวาดจอที่ตามมาเสร็จ */
export async function settle(ms = 400): Promise<void> {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

/** ฐานข้อมูลที่กรอกไว้แล้วของแต่ละฉาก กรอกครั้งเดียวแล้วคัดลอก */
const prepared = new Map<Scene, { files: string; keys: Map<string, string> }>();

async function prepare(scene: Scene): Promise<void> {
  await freshInstall();
  const saved = prepared.get(scene);
  if (saved) {
    fs.cpSync(saved.files, TEST_ROOT, { recursive: true });
    saved.keys.forEach((value, name) => items.set(name, value));
    return;
  }
  if (scene !== 'new') {
    await writeState(await database(), 'onboarding.done', true);
    await grantConsent('process_health_data');
    if (scene === 'entries') await typeIn();
    await closeDatabase();
    const files = `${TEST_ROOT}-${scene}`;
    fs.rmSync(files, { recursive: true, force: true });
    fs.cpSync(TEST_ROOT, files, { recursive: true });
    prepared.set(scene, { files, keys: new Map(items) });
  }
}
afterAll(() => prepared.forEach(({ files }) => fs.rmSync(files, { recursive: true, force: true })));

export async function openScreen(scene: Scene, url = '/') {
  await cleanup();
  await engine.cancel();
  // ข้อความแจ้งผลของรอบก่อนต้องหายไปก่อน
  if (jest.isMockFunction(setTimeout) || 'clock' in setTimeout) await jest.advanceTimersByTimeAsync(10_000);
  await prepare(scene);
  Object.assign(inspector, { access: { permission: 'granted', bluetooth: 'on' }, connectError: null });
  inspector.bands.splice(0, inspector.bands.length, testBand);
  engine.use(inspector, false);
  await restartApp();
  phoneCalls.length = 0;
  const app = await renderRouter('./src/app', { initialUrl: url });
  await settle();
  return app;
}

type Control = { role: string; label: string; element: ReturnType<typeof screen.getByRole> };

const everyControl = (): (Control & { idle: boolean })[] =>
  (['button', 'link', 'tab', 'radio', 'switch', 'checkbox'] as const).flatMap((role) =>
    screen.queryAllByRole(role).map((element) => {
      const { accessibilityLabel: label = '', accessibilityState: state } = element.props as { accessibilityLabel?: string; accessibilityState?: { disabled?: boolean; checked?: boolean; selected?: boolean } };
      const chosen = (role === 'radio' && state?.checked) || (role === 'tab' && state?.selected);
      return { role, label, element, idle: Boolean(state?.disabled || chosen) };
    }),
  );

/** ทุกอย่างที่กดได้ตอนนี้ ไม่รวมตัวเลือกที่เลือกอยู่แล้ว เมื่อมีแผ่นเลื่อนเปิดอยู่จะเห็นเฉพาะบนแผ่น */
export const controls = (): Control[] => everyControl().filter((c) => !c.idle);

/** มีข้อความนี้บนจอ ไม่สนตัวกันตัดคำที่ Text เติมให้ภาษาไทย */
export function shown(text: string): boolean {
  const words = (node: unknown): string => {
    if (typeof node === 'string') return node;
    if (Array.isArray(node)) return node.map(words).join('');
    return node && typeof node === 'object' && 'children' in node ? words(node.children) : '';
  };
  return words(screen.toJSON()).replace(/\u2060/g, '').replace(/\u00A0/g, ' ').includes(text);
}

const sheetOpen = (): boolean => JSON.stringify(screen.toJSON()).includes('"accessibilityViewIsModal":true');

/** แผ่นเลื่อนเดียวกันที่เปิดได้จากหลายหน้า กดครบครั้งเดียวต่อฉาก */
const seenSheets = new Set<string>();

export interface PressReport {
  pressed: number;
  /** กดแล้วไม่มีอะไรเปลี่ยน ทั้งหน้าจอ ที่อยู่ และคำสั่งถึงมือถือ */
  dead: string[];
  nameless: string[];
}

/** กดปุ่มตามชื่อ หรือทำอย่างอื่นก่อน เช่น สั่งให้สายรัดหลุด */
export type Step = string | RegExp | (() => void);
async function take(step: Step): Promise<void> {
  if (typeof step !== 'function') return press(step);
  await act(async () => step());
  await settle();
}

/** ปุ่มที่ต่างกันแค่ตัวเลข เช่น แถวของรายการเดียวกันคนละวัน นับเป็นแบบเดียวกัน */
const shape = (label: string) => label.replace(/[\d.,:/–-]+/g, '#');

/** กดทุกปุ่มของหน้านี้ทีละปุ่มจากสภาพเริ่มต้นเดิม และกดต่อบนแผ่นเลื่อนที่เปิดขึ้นมา */
export async function pressEverything(scene: Scene, url: string, first: readonly Step[] = []): Promise<PressReport> {
  const report: PressReport = { pressed: 0, dead: [], nameless: [] };
  const visit = async (path: number[]): Promise<void> => {
    const start = async () => {
      const app = await openScreen(scene, url);
      for (const step of first) await take(step);
      for (const step of path) {
        await fireEvent.press(controls()[step]!.element);
        await settle();
      }
      return app;
    };
    let app = await start();
    const all = controls().map(({ role, label }) => ({ role, label }));
    const shapes = all.map(({ role, label }) => `${role} ${shape(label)}`);
    let fresh = true;
    for (let i = 0; i < all.length; i++) {
      if (shapes.indexOf(shapes[i]!) !== i) continue;
      if (!fresh) app = await start();
      fresh = false;
      const { role, label } = all[i]!;
      const where = `${url} ${first.filter((f) => typeof f !== 'function').join(' › ')} › ${[...path, i].join('.')} ${role} "${label}"`;
      if (!label.trim()) report.nameless.push(where);
      const state = () => `${app.getPathname()}|${phoneCalls.length}|${JSON.stringify(screen.toJSON())}`;
      const before = state();
      await fireEvent.press(controls()[i]!.element);
      await settle();
      report.pressed += 1;
      if (state() === before) report.dead.push(where);
      if (sheetOpen() && path.length < 2) {
        // เปลี่ยนตัวเลือกบนแผ่นเดิมไม่นับเป็นแผ่นใหม่ นอกจากมีปุ่มเพิ่ม
        const sheet = `${scene}|${everyControl().map((c) => shape(c.label)).join('|')}`;
        if (!seenSheets.has(sheet)) {
          seenSheets.add(sheet);
          await visit([...path, i]);
        }
      }
    }
  };
  await visit([]);
  return report;
}

export async function press(name: string | RegExp, role: 'button' | 'tab' | 'radio' | 'switch' | 'checkbox' = 'button'): Promise<void> {
  await fireEvent.press(screen.getAllByRole(role, { name })[0]!);
  await settle();
}
