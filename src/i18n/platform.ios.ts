// ข้อความที่ต่างไปบน iPhone เพราะชุดนี้วัดชีพจรสดได้ ส่วน Android ยังตรวจสอบสายรัดได้อย่างเดียว
import type { th as main } from './th';

type Overrides = Partial<Record<keyof typeof main, string>>;

const th: Overrides = {
  'home.connectBandSub': 'ดูแบตเตอรี่ และวัดชีพจรสดได้ถ้าสายรัดเปิดให้',
  'welcome.bandSub': 'เชื่อมด้วยบลูทูธ แล้วดูว่าสายรัดส่งค่าใดได้',
  'setup.readOnlySub': 'แอปไม่เปลี่ยนการตั้งค่าของสายรัด สิ่งเดียวที่ขอคือให้ส่งชีพจรผ่านช่องมาตรฐาน เมื่อคุณกดวัด',
  'setup.noHealth': 'ชีพจรสด ถ้าสายรัดเปิดให้',
  'setup.noHealthSub': 'อ่านได้เมื่อสายรัดมีช่องชีพจรมาตรฐาน ค่าอื่น เช่น การนอนและก้าว ต้องรอ SDK ของผู้ผลิต',
  'device.inspectOnly': 'G Band อาจใช้สายรัดไม่ได้ระหว่างที่ต่อกับแอปนี้ กดยกเลิกการเชื่อมต่อเมื่อใช้เสร็จ',
  'heart.howBody': 'ค่าสดมาจากช่องชีพจรมาตรฐานของบลูทูธ บันทึกค่าที่วัดได้จริงนาทีละหนึ่งค่าเฉพาะตอนที่กดวัด ไม่เฉลี่ยและไม่เติมนาทีที่ขาด ส่วนชีพจรขณะพักคำนวณจากช่วงหลับ',
  'heart.noneWhy': 'เชื่อม LOOP แล้ววัดสดได้ ถ้าสายรัดมีช่องชีพจรมาตรฐาน ค่าย้อนหลังต้องรอ SDK ของผู้ผลิต',
};

const en: Overrides = {
  'home.connectBandSub': 'See the battery, and measure live heart rate if the band offers it',
  'welcome.bandSub': 'Connect over Bluetooth and see which values the band can send',
  'setup.readOnlySub': 'The app changes no settings on the band. The one thing it asks for is heart rate over the standard service, when you start measuring.',
  'setup.noHealth': 'Live heart rate, if the band offers it',
  'setup.noHealthSub': "Works when the band has the standard heart rate service. Other values, such as sleep and steps, need the vendor's SDK.",
  'device.inspectOnly': 'G Band may not be able to use the band while it is connected here. Disconnect when you are done.',
  'heart.howBody': 'Live values come from the standard Bluetooth heart rate service. While you measure, one real reading a minute is saved, with no averaging and no filling of missing minutes. Resting heart rate is worked out from sleep.',
  'heart.noneWhy': "Connect LOOP to measure live, if the band has the standard heart rate service. Past values need the vendor's SDK.",
};

export const OVERRIDES: Record<'th' | 'en', Overrides> = { th, en };
