// ทุกปุ่มในแท็บหลักและหน้าตั้งค่าต้องทำอะไรบางอย่าง และต้องมีชื่อให้โปรแกรมอ่านหน้าจออ่าน
import { pressEverything, type Scene } from '../support/screens';

describe.each<Scene>(['entries', 'empty'])('มีข้อมูลแบบ %s', (scene) => {
  it.each(['/', '/health', '/profile', '/settings'])('ทุกปุ่มของ %s ทำงาน', async (url) => {
    const report = await pressEverything(scene, url);
    expect(report).toEqual({ pressed: expect.any(Number), dead: [], nameless: [] });
    expect(report.pressed).toBeGreaterThan(5);
  });
});
