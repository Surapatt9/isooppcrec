// ทุกปุ่มในหน้าข้อมูลสุขภาพต้องทำอะไรบางอย่าง ทั้งตอนมีและไม่มีข้อมูล
import { pressEverything, type Scene } from '../support/screens';

describe.each<Scene>(['entries', 'empty'])('มีข้อมูลแบบ %s', (scene) => {
  it.each(['/heart-rate', '/sleep', '/activity', '/glucose', '/body'])('ทุกปุ่มของ %s ทำงาน', async (url) => {
    const report = await pressEverything(scene, url);
    expect(report).toEqual({ pressed: expect.any(Number), dead: [], nameless: [] });
    expect(report.pressed).toBeGreaterThan(4);
  });
});
