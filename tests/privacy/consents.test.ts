import fs from 'fs';
import path from 'path';

import { database } from '@/db/open';
import { savePreferences } from '@/db/profile';
import { enqueue } from '@/db/syncLog';
import { ingest } from '@/engine/ingest';
import { consentHistory } from '@/db/consents';
import { consentState, grantConsent, isAllowed, PURPOSES, withdrawConsent } from '@/privacy/consents';
import { CONSENT_VERSIONS, consentText } from '@/privacy/consentTexts';

import { freshAppWithConsent, freshInstall, manualDraft } from '../support/app';

const weight = () => manualDraft('weight', 65, 'kg', '2026-12-25T01:00:00.000Z');

describe('ความยินยอม', () => {
  beforeEach(freshInstall);

  it('ค่าเริ่มต้นคือไม่ยินยอมทุกข้อ และแอปไม่บันทึกข้อมูลสุขภาพ', async () => {
    for (const purpose of PURPOSES) expect(await consentState(purpose)).toMatchObject({ granted: false, asked: false });
    await expect(ingest([weight()])).rejects.toMatchObject({ name: 'ConsentRequiredError', purpose: 'process_health_data' });
  });

  it('ถอนข้อหนึ่งไม่กระทบข้ออื่น และหยุดบันทึกทันที', async () => {
    await grantConsent('process_health_data');
    await grantConsent('notifications');
    await withdrawConsent('process_health_data');
    expect(await isAllowed('notifications')).toBe(true);
    await expect(ingest([weight()])).rejects.toMatchObject({ purpose: 'process_health_data' });
  });

  it('ประวัติเก็บทุกครั้งที่ตอบ และแก้หรือลบไม่ได้', async () => {
    await grantConsent('cloud_sync');
    await withdrawConsent('cloud_sync');
    const db = await database();
    expect((await consentHistory(db)).map((c) => c.granted)).toEqual([false, true]);
    await expect(db.run('UPDATE consents SET granted = 1')).rejects.toThrow();
    await expect(db.run('DELETE FROM consents')).rejects.toThrow();
  });

  it('ข้อความเปลี่ยนสาระสำคัญแล้วความยินยอมเดิมใช้ไม่ได้', async () => {
    await grantConsent('cloud_sync');
    const before = CONSENT_VERSIONS.cloud_sync;
    CONSENT_VERSIONS.cloud_sync = 'next';
    expect(await consentState('cloud_sync')).toMatchObject({ granted: false, asked: true });
    CONSENT_VERSIONS.cloud_sync = before;
  });

  it.each(['th', 'en'] as const)('ทุกข้อบอกครบว่าส่งอะไร ให้ใคร ที่ใด นานเท่าใด และถอนอย่างไร (%s)', (language) => {
    for (const purpose of PURPOSES) {
      for (const text of Object.values(consentText(purpose, language))) expect(text.trim()).not.toBe('');
    }
  });
});

describe('ไม่ยินยอม ไม่มีข้อมูลออกจากมือถือทางใดเลย', () => {
  const sent = jest.fn();
  beforeEach(async () => {
    sent.mockReset();
    await freshAppWithConsent();
  });

  it.each([
    ['ไม่ยินยอมเลย', []],
    ['ยินยอมคลาวด์แต่ไม่ยินยอมส่งข้ามประเทศ', ['cloud_sync']],
    ['ยินยอมส่งข้ามประเทศแต่ไม่ยินยอมคลาวด์', ['cross_border_transfer']],
  ] as const)('คลาวด์: %s', async (_, granted) => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.invalid';
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
    await jest.isolateModulesAsync(async () => {
      jest.doMock('@supabase/supabase-js', () => ({
        isAuthError: () => false,
        // แตะตัวเชื่อมคลาวด์เมื่อใดถือว่าส่งข้อมูล
        createClient: () => new Proxy({}, { get: (_target, name) => (sent(name), () => { throw new Error('sent'); }) }),
      }));
      const app = require('../support/phoneModules') as typeof import('../support/phoneModules');
      const log = require('@/db/syncLog') as { enqueue: typeof enqueue };
      const profile = require('@/db/profile') as { savePreferences: typeof savePreferences };
      await app.app.freshAppWithConsent();
      for (const purpose of granted) await app.consents.grantConsent(purpose);
      await expect(app.cloudSync.enableCloud()).rejects.toMatchObject({ name: 'ConsentRequiredError' });
      // แม้ค่าตั้งเพี้ยนจนดูเหมือนเปิดอยู่ ก็ต้องไม่ส่ง
      const db = await app.opened.database();
      await profile.savePreferences(db, { cloudSync: true });
      const { ids } = await app.ingest([weight()]);
      await log.enqueue(db, 'cloud', [{ table: 'body_metrics', recordId: ids[0]!, operation: 'upsert' }]);
      expect(await app.cloudSync.syncNow('manual')).toBe('consent');
      await app.opened.closeDatabase();
    });
    jest.dontMock('@supabase/supabase-js');
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    expect(sent).not.toHaveBeenCalled();
  });

  it('มีเฉพาะไฟล์ที่ตกลงไว้เท่านั้นที่ติดต่อเครือข่ายหรือส่งไฟล์ออกได้', () => {
    const root = path.join(__dirname, '../../src');
    const users = (fs.readdirSync(root, { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /\bfetch\(|XMLHttpRequest|WebSocket\(|\bcloud\(\)|expo-sharing|supabase-js|openAuthSessionAsync|navigator\.share\(|location\.assign|sendBeacon/.test(fs.readFileSync(path.join(root, f), 'utf8')))
      .sort();
    expect(users).toEqual([
      'cloud/browserLogin.ts', 'cloud/browserLogin.web.ts', 'cloud/client.ts', 'cloud/cloudSync.ts', 'cloud/deleteAccount.ts', 'cloud/problems.ts', 'cloud/session.ts', 'cloud/twoFactor.ts',
      // แชร์ได้เฉพาะลิงก์ของแอป ตรวจในข้อถัดไป
      'queries/useWebApp.web.ts',
      'reports/share.ts', 'reports/share.web.ts',
    ]);
  });

  it('หน้าแชร์ลิงก์ส่งออกเฉพาะที่อยู่ของแอป', () => {
    const code = fs.readFileSync(path.join(__dirname, '../../src/queries/useWebApp.web.ts'), 'utf8');
    expect(code.match(/navigator\.share\(.*?\)\./g)).toEqual(["navigator.share({ title: 'isoop', url: linkTo() })."]);
  });
});
