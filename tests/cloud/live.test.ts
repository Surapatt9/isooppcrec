/**
 * ทดสอบกับ Supabase ที่รันในเครื่องนักพัฒนา (npx supabase start) ข้ามทั้งชุดถ้าไม่ได้ตั้งค่าไว้ วิธีรันอยู่ใน README
 * @jest-environment ./tests/support/liveEnvironment.js
 */
import { createHmac } from 'crypto';

import { newPhone, type Phone } from '../support/phones';

const MAIL = process.env.LOOP_TEST_MAILPIT_URL;
const live = MAIL && process.env.EXPO_PUBLIC_SUPABASE_URL ? describe : describe.skip;

const PASSWORD = 'correct horse battery 12';
const newEmail = () => `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
const WEIGHT = { types: ['weight'] as const };

/** กดลิงก์ในอีเมลเหมือนผู้ใช้ แล้วคืนลิงก์ที่จะเปิดแอป */
async function linkFromMail(email: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const found = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const newest = found.messages?.[0];
    if (newest) {
      const { HTML } = await (await fetch(`${MAIL}/api/v1/message/${newest.ID}`)).json();
      const url = /href="([^"]+)"/.exec(HTML)![1]!.replace(/&amp;/g, '&');
      await fetch(`${MAIL}/api/v1/messages`, { method: 'DELETE', body: JSON.stringify({ IDs: [newest.ID] }) });
      return (await fetch(url, { redirect: 'manual' })).headers.get('location')!;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('no mail');
}

function totp(secret: string, at = Date.now()): string {
  const bits = [...secret].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const mac = createHmac('sha1', key).update(counter).digest();
  return ((mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
}

async function allowCloud(phone: Phone): Promise<void> {
  for (const purpose of ['process_health_data', 'cloud_sync', 'cross_border_transfer'] as const) await phone.consents.grantConsent(purpose);
}

const weights = async (phone: Phone) => (await phone.records.readRecords(await phone.opened.database(), WEIGHT)).map((r) => r.value);

live('บัญชีและการสำรองบนคลาวด์', () => {
  jest.setTimeout(60_000);
  let a: Phone;
  let b: Phone;
  const email = newEmail();

  beforeAll(async () => {
    a = await newPhone('a');
    b = await newPhone('b');
  });
  afterAll(async () => {
    for (const phone of [a, b]) {
      await phone.removal.eraseHere();
    }
  });

  it('สมัคร ยืนยันอีเมล แล้วเข้าสู่ระบบได้ และเก็บ session ในฐานข้อมูลที่เข้ารหัส', async () => {
    expect(await a.account.signUp(email, PASSWORD)).toBe('check_email');
    await expect(a.account.signIn(email, PASSWORD)).rejects.toMatchObject({ problem: 'not_confirmed' });
    expect(await a.account.openLink(await linkFromMail(email))).toEqual({ result: 'done', reset: false });
    expect(await a.account.currentAccount()).toEqual({ email, needsSecondStep: false });
    const db = await a.opened.database();
    expect((await db.get<{ n: number }>("SELECT count(*) AS n FROM local_state WHERE key LIKE 'auth.%token'"))?.n).toBe(1);
  });

  it('สมัครด้วยอีเมลที่มีบัญชีแล้วได้คำตอบเดียวกับอีเมลใหม่', async () => {
    expect(await b.account.signUp(email, 'another long password')).toBe('check_email');
    await expect(b.account.signIn(email, 'another long password')).rejects.toMatchObject({ problem: 'wrong_password' });
  });

  it('ไม่ยินยอม เปิดสำรองไม่ได้ และไม่มีข้อมูลขึ้นคลาวด์', async () => {
    await a.consents.grantConsent('process_health_data');
    await a.ingest([a.app.manualDraft('weight', 65, 'kg', '2026-12-24T01:00:00.000Z')]);
    await a.consents.grantConsent('cloud_sync');
    await expect(a.cloudSync.enableCloud()).rejects.toMatchObject({ purpose: 'cross_border_transfer' });
    expect((await a.cloud().from('body_metrics').select('id')).data).toEqual([]);
  });

  it('เซิร์ฟเวอร์ปฏิเสธเองเมื่อไม่มีความยินยอม แม้แอปจะส่งไป', async () => {
    const { error } = await a.cloud().rpc('save_records', { target: 'body_metrics', items: [] });
    expect(error?.message).toBe('consent_required');
  });

  it('เปิดสำรองแล้วเครื่องที่สองได้ข้อมูลเดิมครบ', async () => {
    await a.profile.saveProfile(await a.opened.database(), { birthYear: 1992, heightCm: 170 });
    await a.profile.savePreferences(await a.opened.database(), { goals: { steps: 8000 } });
    await a.consents.grantConsent('cross_border_transfer');
    expect(await a.cloudSync.enableCloud()).toBeNull();
    expect((await a.cloudSync.cloudState()).waiting).toBe(0);

    expect(await b.account.signIn(email, PASSWORD)).toBe('done');
    await allowCloud(b);
    expect(await b.cloudSync.enableCloud()).toBeNull();
    expect(await weights(b)).toEqual([65]);
    expect(await b.profile.readProfile(await b.opened.database())).toMatchObject({ birthYear: 1992, heightCm: 170 });
    expect((await b.profile.readPreferences(await b.opened.database())).goals.steps).toBe(8000);
  });

  it('ซิงก์ซ้ำหลายรอบไม่เกิดรายการซ้ำ', async () => {
    for (let i = 0; i < 2; i++) {
      expect(await a.cloudSync.syncNow('manual')).toBeNull();
      expect(await b.cloudSync.syncNow('manual')).toBeNull();
    }
    expect(await weights(a)).toEqual([65]);
    expect(await weights(b)).toEqual([65]);
    expect((await a.cloud().from('body_metrics').select('id')).data).toHaveLength(1);
  });

  it('แก้ในเครื่องหนึ่งแล้วอีกเครื่องเปลี่ยนตาม', async () => {
    const [record] = await a.records.readRecords(await a.opened.database(), WEIGHT);
    const draft = a.app.manualDraft('weight', 64.2, 'kg', record!.measuredAt, { sourceVersion: 2 });
    // กุญแจกันซ้ำมาจากรหัสรายการเดิม จึงใช้ระเบียนเดิมแล้วเปลี่ยนเฉพาะค่า
    const db = await a.opened.database();
    await a.records.saveRecord(db, { ...record!, value: draft.value, sourceVersion: 2 });
    await db.run("INSERT INTO sync_queue (target, table_name, record_id, operation, queued_at) VALUES ('cloud', 'body_metrics', ?, 'upsert', ?)", [
      record!.id, '2026-12-26T00:00:00.000Z',
    ]);
    await a.cloudSync.syncNow('manual');
    await b.cloudSync.syncNow('manual');
    expect(await weights(b)).toEqual([64.2]);
  });

  it('ลบแล้วหายทั้งสองเครื่อง และเลิกทำแล้วกลับมาทั้งสองเครื่อง', async () => {
    const [record] = await b.records.readRecords(await b.opened.database(), WEIGHT);
    await b.deletion.deleteEntry('weight', record!.id);
    await b.cloudSync.syncNow('manual');
    await a.cloudSync.syncNow('manual');
    expect(await weights(a)).toEqual([]);
    await b.deletion.undoDelete('weight', record!.id);
    await b.cloudSync.syncNow('manual');
    await a.cloudSync.syncNow('manual');
    expect(await weights(a)).toEqual([64.2]);
  });

  it('ลบตามชนิดแล้วไม่กลับมาจากคลาวด์หรืออีกเครื่อง แต่ค่าที่กรอกใหม่ภายหลังยังอยู่', async () => {
    await a.deletion.eraseByKind({ kinds: ['body'], days: null });
    await new Promise((r) => setTimeout(r, 5));
    await b.ingest([b.app.manualDraft('weight', 70, 'kg', '2026-12-25T01:00:00.000Z')]);
    await a.cloudSync.syncNow('manual');
    expect(await weights(a)).toEqual([]);
    await b.cloudSync.syncNow('manual');
    await a.cloudSync.syncNow('manual');
    expect(await weights(b)).toEqual([70]);
    expect(await weights(a)).toEqual([70]);
  });

  it('ข้อมูลทุกชนิดที่กรอกเองไปและกลับได้ครบทุกช่อง', async () => {
    const at = '2026-12-25T12:30:00.000Z';
    const { inserted, rejected } = await a.ingest([
      a.app.manualDraft('blood_glucose', 5.4, 'mmol/L', at, { details: { meal_context: 'fasting', specimen: 'capillary_blood' } }),
      a.app.manualDraft('blood_pressure', null, 'mmHg', at, { details: { systolic: 118, diastolic: 76, method: 'cuff' } }),
      a.app.manualDraft('workout', null, 's', at, {
        end: { utc: '2026-12-25T13:00:00.000Z' },
        details: { sport: 'running', duration_seconds: 1800, distance_m: 5000, active_calories_kcal: 320, avg_hr_bpm: null, max_hr_bpm: null, has_route: false },
      }),
      a.app.manualDraft('sleep_session', null, 'min', '2026-12-24T16:00:00.000Z', {
        end: { utc: '2026-12-25T00:00:00.000Z' },
        details: { asleep_minutes: null, awake_minutes: null, has_stages: false, source_quality_score: null },
      }),
      a.app.manualDraft('body_fat', 21.5, '%', at),
    ]);
    expect(rejected).toEqual([]);
    expect(inserted).toBe(5);
    await a.cloudSync.syncNow('manual');
    expect(await b.cloudSync.syncNow('manual')).toBeNull();
    const types = ['blood_glucose', 'blood_pressure', 'workout', 'sleep_session', 'body_fat'] as const;
    const compare = async (phone: Phone) =>
      (await phone.records.readRecords(await phone.opened.database(), { types })).map(({ userId: _u, updatedAt: _t, syncStatus: _s, ...rest }) => rest);
    expect(await compare(b)).toEqual(await compare(a));
  });

  it('ถอนความยินยอมแล้วหยุดส่งทันที และเครื่องอื่นถูกปฏิเสธด้วย', async () => {
    await a.consents.withdrawConsent('cross_border_transfer');
    expect((await a.cloudSync.cloudState()).enabled).toBe(false);
    await a.ingest([a.app.manualDraft('weight', 71, 'kg', '2026-12-26T01:00:00.000Z')]);
    expect((await a.cloudSync.cloudState()).waiting).toBe(0);
    await new Promise((r) => setTimeout(r, 500));
    await b.ingest([b.app.manualDraft('weight', 72, 'kg', '2026-12-26T02:00:00.000Z')]);
    expect(await b.cloudSync.syncNow('manual')).toBe('consent');
    const { data } = await b.cloud().from('body_metrics').select('value').eq('data_type', 'weight');
    expect(data).toEqual([{ value: 70 }]);
  });

  it('ลบสำเนาบนคลาวด์ได้แม้ถอนความยินยอมแล้ว ข้อมูลในเครื่องยังอยู่', async () => {
    await a.cloudSync.eraseCloudCopy();
    expect((await a.cloud().from('body_metrics').select('id')).data).toEqual([]);
    expect(await weights(a)).toEqual([71, 70]);
  });

  it('ลืมรหัส ตั้งรหัสใหม่จากลิงก์ในอีเมล', async () => {
    await a.account.signOut();
    expect(await a.account.currentAccount()).toBeNull();
    await a.account.sendPasswordReset(email);
    expect(await a.account.openLink(await linkFromMail(email))).toEqual({ result: 'done', reset: true });
    await a.account.setNewPassword(`${PASSWORD} new`);
    await a.account.signOut();
    expect(await a.account.signIn(email, `${PASSWORD} new`)).toBe('done');
    await expect(a.account.openLink('isoop://login?code=00000000-0000-0000-0000-000000000000')).rejects.toMatchObject({ problem: 'expired_link' });
  });

  it('เปิดสองขั้นแล้วเครื่องที่ใส่แค่รหัสผ่านอ่านอะไรไม่ได้จนกว่าจะใส่รหัส 6 หลัก', async () => {
    const added = await a.twoFactor.addAuthenticator('มือถือ');
    await expect(a.twoFactor.confirmCode('000000', added.id)).rejects.toMatchObject({ problem: 'wrong_code' });
    await a.twoFactor.confirmCode(totp(added.secret), added.id);
    expect(await a.twoFactor.authenticators()).toMatchObject([{ name: 'มือถือ' }]);

    await b.account.signOut();
    expect(await b.account.signIn(email, `${PASSWORD} new`)).toBe('second_step');
    expect((await b.cloud().from('users').select('id')).data).toEqual([]);
    await expect(b.removal.deleteAccountAndData()).rejects.toMatchObject({ problem: 'second_step' });
    await b.twoFactor.confirmCode(totp(added.secret, Date.now() + 30_000));
    expect((await b.cloud().from('users').select('id')).data).toHaveLength(1);
  });

  it('ลบบัญชีแล้วไม่เหลือข้อมูลบนคลาวด์และในเครื่อง และเครื่องอื่นออกจากระบบ', async () => {
    const elsewhere = await b.cloud().auth.getSession();
    await a.removal.deleteAccountAndData();
    expect(await a.account.currentAccount()).toBeNull();
    expect(await weights(a)).toEqual([]);
    await expect(a.account.signIn(email, `${PASSWORD} new`)).rejects.toMatchObject({ problem: 'wrong_password' });
    const { data } = await b.cloud().auth.getUser(elsewhere.data.session!.access_token);
    expect(data.user).toBeNull();
    // ข้อมูลในเครื่อง B เป็นของผู้ใช้ จึงไม่หายไปเอง
    expect((await weights(b)).length).toBeGreaterThan(0);
  });
});
