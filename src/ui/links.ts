// ที่อยู่ของแอปและเว็บอื่นที่แอปพาไป เปิดเมื่อผู้ใช้กดเท่านั้น และไม่มีข้อมูลของผู้ใช้อยู่ในลิงก์
const appStore = (id: number) => `https://apps.apple.com/app/id${id}`;
const googlePlay = (id: string) => `https://play.google.com/store/apps/details?id=${id}`;

export const LINKS = {
  gBand: { apple: appStore(6447599368), google: googlePlay('com.vpgband.app') },
  nrfConnect: { apple: appStore(1054362403), google: googlePlay('no.nordicsemi.android.mcp') },
  /** มีเฉพาะ iPhone และ iPad */
  bluefy: appStore(1492822055),
  emergency: 'tel:1669',
} as const;
