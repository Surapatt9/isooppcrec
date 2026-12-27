// กันไฟล์ของแอปออกจากการสำรองของ Android ทุกแบบ รวมถึงการย้ายข้อมูลระหว่างเครื่องบน Android 12 ขึ้นไป
// allowBackup: false อย่างเดียวไม่พอ เพราะมือถือบางยี่ห้อยังย้ายข้อมูลแอปไปเครื่องใหม่ได้
// ฝั่ง iOS ทำใน modules/private-storage เพราะต้องตั้งค่าที่ไฟล์ตอนแอปทำงาน
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');

const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external'];
const exclude = (indent) => DOMAINS.map((d) => `${indent}<exclude domain="${d}" path="." />`).join('\n');

const FULL_BACKUP = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
${exclude('  ')}
</full-backup-content>
`;

const EXTRACTION = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${exclude('    ')}
  </cloud-backup>
  <device-transfer>
${exclude('    ')}
  </device-transfer>
</data-extraction-rules>
`;

module.exports = function withoutBackup(config) {
  config = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$['android:allowBackup'] = 'false';
    app.$['android:fullBackupContent'] = '@xml/isoop_full_backup';
    app.$['android:dataExtractionRules'] = '@xml/isoop_data_extraction';
    return mod;
  });
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(path.join(dir, 'isoop_full_backup.xml'), FULL_BACKUP);
      await fs.promises.writeFile(path.join(dir, 'isoop_data_extraction.xml'), EXTRACTION);
      return mod;
    },
  ]);
};
