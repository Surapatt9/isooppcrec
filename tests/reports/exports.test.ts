import fs from 'fs';

import { ingest } from '@/engine/ingest';
import { setDisplay } from '@/i18n';
import { DEFAULTS, savePreferences } from '@/db/profile';
import { database } from '@/db/open';
import { grantConsent } from '@/privacy/consents';
import { readRecords } from '@/db/healthRecords';
import { cell, csvText } from '@/reports/exportCsv';
import { chartSvg, pdfHtml } from '@/reports/exportPdf';
import { makeBackup, readBackupInfo, restoreFrom } from '@/reports/backupFile';

import { freshAppWithConsent, freshInstall, manualDraft } from '../support/app';

const PASS = 'รหัสลับยาวพอสมควร';
const pathOf = (uri: string) => decodeURIComponent(uri.replace('file://', ''));
const weights = async () => (await readRecords(await database(), { types: ['weight'], order: 'asc' })).map((r) => r.value);

beforeEach(async () => {
  await freshAppWithConsent();
  setDisplay(DEFAULTS.display);
});

describe('CSV', () => {
  it('ข้อความที่โปรแกรมตารางอาจรันเป็นสูตรถูกทำให้เป็นข้อความธรรมดา ตัวเลขไม่ถูกแก้', () => {
    expect(cell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(cell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(cell(-2.5)).toBe('-2.5');
    expect(cell('a,b')).toBe('"a,b"');
    expect(cell(null)).toBe('');
  });

  it('ทุกแถวมีหน่วย เวลาท้องถิ่น เวลา UTC และที่มา', async () => {
    await ingest([
      manualDraft('blood_glucose', 5.4, 'mmol/L', '2026-12-25T12:30:00.000Z', { details: { meal_context: 'fasting', specimen: 'capillary_blood' } }),
      manualDraft('blood_pressure', null, 'mmHg', '2026-12-25T13:00:00.000Z', { details: { systolic: 118, diastolic: 76, method: 'cuff' } }),
    ]);
    const text = await csvText({ types: ['blood_glucose', 'blood_pressure'] });
    expect(text.startsWith('\uFEFF')).toBe(true);
    const [head, glucose, pressure, end] = text.slice(1).split('\r\n');
    expect(head!.split(',')).toHaveLength(13);
    expect(glucose).toContain('5.4,mmol/L,2026-12-25T19:30:00');
    expect(glucose).toContain('2026-12-25T12:30:00.000Z,ข้อมูลที่ผู้ใช้กรอกเอง');
    expect(pressure).toContain('118/76,mmHg');
    expect(end).toBe('');
  });
});

describe('PDF', () => {
  it('ไม่มีข้อมูล บอกว่าไม่มี และไม่โหลดอะไรจากเครือข่าย', async () => {
    const html = await pdfHtml({ types: ['weight'] });
    expect(html).not.toMatch(/https?:|<script|<img/);
    expect(html).not.toMatch(/<table/);
  });

  it('เส้นกราฟขาดในวันที่ไม่มีข้อมูล', () => {
    const day = (d: string, value: number) => ({ day: d, value, min: value, max: value, count: 1 }) as never;
    const svg = chartSvg([day('2026-12-01', 60), day('2026-12-02', 61), day('2026-12-05', 62)]);
    expect(svg.match(/M[\d.]+ [\d.]+/g)!.length).toBeGreaterThanOrEqual(2);
    expect(svg.match(/L[\d.]+ [\d.]+/g)).toHaveLength(1);
  });

  it('แสดงค่าเฉลี่ยพร้อมหน่วยและที่มา', async () => {
    await ingest([manualDraft('weight', 64, 'kg', '2026-12-24T01:00:00.000Z'), manualDraft('weight', 66, 'kg', '2026-12-25T01:00:00.000Z')]);
    const html = await pdfHtml({ types: ['weight'] });
    expect(html).toContain('65.0 กก.');
    expect(html).toContain('กรอกเอง');
  });

  it('น้ำตาลก่อนและหลังอาหารอยู่คนละตาราง ไม่เฉลี่ยรวมกัน', async () => {
    const at = (meal_context: 'fasting' | 'after_meal', value: number, time: string) =>
      manualDraft('blood_glucose', value, 'mg/dL', time, { details: { meal_context, specimen: 'capillary_blood' } });
    await ingest([at('fasting', 90, '2026-12-25T00:00:00.000Z'), at('after_meal', 140, '2026-12-25T06:00:00.000Z')]);
    const html = await pdfHtml({ types: ['blood_glucose'] });
    expect(html.match(/<table/g)).toHaveLength(2);
    expect(html).toContain('90 mg/dL');
    expect(html).toContain('140 mg/dL');
    expect(html).not.toContain('115 mg/dL');
  });
});

describe('ไฟล์สำรอง', () => {
  beforeEach(async () => {
    await ingest([manualDraft('weight', 64, 'kg', '2026-12-24T01:00:00.000Z'), manualDraft('weight', 66, 'kg', '2026-12-25T01:00:00.000Z')]);
    await savePreferences(await database(), { goals: { steps: 7000 } });
  });

  it('เข้ารหัสทั้งไฟล์ และเปิดด้วยรหัสอื่นไม่ได้', async () => {
    const file = await makeBackup(PASS);
    const bytes = fs.readFileSync(pathOf(file.uri));
    expect(bytes.includes('SQLite format 3')).toBe(false);
    expect(bytes.includes('body_metrics')).toBe(false);
    await expect(readBackupInfo(file, 'รหัสอื่นที่ยาวพอกัน')).rejects.toMatchObject({ problem: 'wrong_password' });
    expect(await readBackupInfo(file, PASS.normalize('NFD'))).toMatchObject({ records: 2 });
  });

  it('รหัสสั้นกว่า 12 ตัวใช้ไม่ได้', async () => {
    await expect(makeBackup('สั้นไป')).rejects.toThrow('passphrase_too_short');
  });

  it('กู้คืนบนมือถือเครื่องใหม่ได้ครบ และแทนที่ข้อมูลเดิมทั้งหมด', async () => {
    const file = await makeBackup(PASS);
    const saved = fs.readFileSync(pathOf(file.uri));
    await freshInstall();
    await grantConsent('process_health_data');
    await ingest([manualDraft('weight', 99, 'kg', '2026-12-26T01:00:00.000Z')]);
    fs.mkdirSync(pathOf(file.uri).replace(/\/[^/]+$/, ''), { recursive: true });
    fs.writeFileSync(pathOf(file.uri), saved);

    expect(await restoreFrom(file, PASS)).toMatchObject({ records: 2 });
    expect(await weights()).toEqual([64, 66]);
    // หลังกู้คืน แอปยังบันทึกต่อได้ และประวัติความยินยอมยังแก้ไม่ได้
    expect((await ingest([manualDraft('weight', 67, 'kg', '2026-12-26T01:00:00.000Z')])).inserted).toBe(1);
    await expect((await database()).run('DELETE FROM consents')).rejects.toThrow();
  });

  it('ไฟล์ที่ไม่ใช่ไฟล์สำรองไม่ทำให้ข้อมูลเดิมเสียหาย', async () => {
    const file = await makeBackup(PASS);
    fs.writeFileSync(pathOf(file.uri), 'hello');
    await expect(restoreFrom(file, PASS)).rejects.toMatchObject({ name: 'BackupError' });
    expect(await weights()).toEqual([64, 66]);
  });
});
