// ข้อความขอความยินยอม 6 ข้อ แต่ละข้อบอก 5 เรื่อง: ส่งอะไร ให้ใคร ประเทศใด เก็บนานเท่าใด ถอนอย่างไร
// แก้สาระสำคัญของข้อใดต้องเพิ่มเลขเวอร์ชันของข้อนั้น แอปจะถามผู้ใช้ใหม่เอง
import type { Purpose } from '../db/consents';

export const CONSENT_VERSIONS: Record<Purpose, string> = {
  process_health_data: '1',
  cloud_sync: '1',
  cross_border_transfer: '1',
  vendor_sdk_server: '1',
  ai_analysis: '1',
  notifications: '1',
};

export interface ConsentText {
  name: string;
  /** หัวข้อเป็นคำถามในหน้าขอความยินยอม */
  question: string;
  why: string;
  what: string;
  who: string;
  where: string;
  howLong: string;
  withdraw: string;
  /** ผลเมื่อถอน */
  ifWithdrawn: string;
}

type Texts = Record<Purpose, ConsentText>;

const th: Texts = {
  process_health_data: {
    name: 'เก็บข้อมูลสุขภาพในแอป',
    question: 'อนุญาตให้เก็บข้อมูลสุขภาพไหม',
    why: 'แอปต้องใช้เพื่อแสดงกราฟและคำนวณคะแนน',
    what: 'ชีพจร การนอน กิจกรรม และค่าที่คุณกรอก ไม่ส่งออกจากเครื่องนี้',
    who: 'คุณคนเดียว',
    where: 'อยู่ในเครื่องนี้',
    howLong: 'จนกว่าคุณจะลบ',
    withdraw: 'โปรไฟล์ แล้วเลือกความเป็นส่วนตัว ถอนได้ในครั้งเดียว',
    ifWithdrawn: 'แอปหยุดบันทึกข้อมูลใหม่ ค่าเดิมยังอยู่จนกว่าคุณจะลบ',
  },
  cloud_sync: {
    name: 'สำรองขึ้นคลาวด์',
    question: 'ให้สำรองข้อมูลขึ้นคลาวด์ไหม',
    why: 'กู้ข้อมูลได้เมื่อเปลี่ยนเครื่องหรือเครื่องหาย',
    what: 'ข้อมูลสุขภาพในแอป ส่งผ่านช่องทางที่เข้ารหัส',
    who: 'Supabase บริการฐานข้อมูลของแอป',
    where: 'สิงคโปร์',
    howLong: 'จนกว่าคุณจะลบหรือปิดบัญชี',
    withdraw: 'โปรไฟล์ แล้วเลือกความเป็นส่วนตัว จากนั้นเลือกว่าจะลบสำเนาไหม',
    ifWithdrawn: 'หยุดส่งทันที แล้วถามว่าจะลบสำเนาบนคลาวด์ไหม',
  },
  cross_border_transfer: {
    name: 'ส่งข้อมูลข้ามประเทศ',
    question: 'ให้ส่งข้อมูลไปต่างประเทศไหม',
    why: 'คลาวด์ของแอปอยู่นอกประเทศไทย เรื่องนี้ต้องขอแยกจากข้ออื่น',
    what: 'ข้อมูลของคลาวด์และ AI ที่คุณเปิดไว้',
    who: 'Supabase และบริการ AI ที่คุณเลือกเปิดภายหลัง',
    where: 'สิงคโปร์ ส่วนประเทศของบริการ AI จะระบุก่อนเปิดใช้',
    howLong: 'ตามแต่ละบริการ',
    withdraw: 'โปรไฟล์ แล้วเลือกความเป็นส่วนตัว คลาวด์และ AI หยุดพร้อมกัน',
    ifWithdrawn: 'คลาวด์และ AI ที่อยู่ต่างประเทศปิดทันที',
  },
  vendor_sdk_server: {
    name: 'ให้ SDK ติดต่อเซิร์ฟเวอร์ผู้ผลิต',
    question: 'ให้ SDK ของผู้ผลิตติดต่อเซิร์ฟเวอร์ไหม',
    why: 'จำเป็นเมื่ออ่านข้อมูลจาก LOOP ผ่าน SDK ทางการ',
    what: 'ชื่อแอป รุ่นมือถือ หมายเลขเครื่อง เวอร์ชัน และ MAC ของสายรัด',
    who: 'Veepoo ผู้ผลิต SDK',
    where: 'ยังไม่ยืนยัน กำลังสอบถามผู้ผลิต',
    howLong: 'ยังไม่ยืนยัน กำลังสอบถามผู้ผลิต',
    withdraw: 'โปรไฟล์ แล้วเลือกความเป็นส่วนตัว การเชื่อม LOOP จะหยุด',
    ifWithdrawn: 'การเชื่อม LOOP โดยตรงหยุดทำงาน ข้อมูลที่ส่งถึง Veepoo แล้วเราลบให้ไม่ได้',
  },
  ai_analysis: {
    name: 'ใช้ AI วิเคราะห์',
    question: 'ให้ AI ช่วยวิเคราะห์ไหม',
    why: 'AI เขียนคำอธิบายจากค่าสรุปที่คำนวณไว้ในเครื่องนี้',
    what: 'ค่าสรุปและข้อความที่คุณพิมพ์ ไม่มีชื่อ อีเมล หรือค่ารายนาที',
    who: 'ยังไม่ได้เลือกบริการ ชื่อจะแสดงตรงนี้ก่อนเปิดใช้',
    where: 'ระบุเมื่อเลือกบริการแล้ว',
    howLong: 'ในแอปจนกว่าคุณจะลบ ฝั่งบริการระบุเมื่อเลือกแล้ว',
    withdraw: 'โปรไฟล์ แล้วเลือกความเป็นส่วนตัว แอปใช้ข้อความแม่แบบแทน',
    ifWithdrawn: 'หยุดส่งทันที และลบประวัติแชตบนเซิร์ฟเวอร์',
  },
  notifications: {
    name: 'รับการแจ้งเตือน',
    question: 'ให้แอปส่งการแจ้งเตือนไหม',
    why: 'แอปเตือนเมื่อค่าของคุณเปลี่ยนจากปกติ',
    what: 'ไม่ส่งออก แอปสร้างการแจ้งเตือนในเครื่องนี้เอง',
    who: 'คุณคนเดียว',
    where: 'อยู่ในเครื่องนี้',
    howLong: 'จนกว่าคุณจะลบประวัติ',
    withdraw: 'โปรไฟล์ แล้วเลือกความเป็นส่วนตัว หรือปิดทีละชนิด',
    ifWithdrawn: 'การแจ้งเตือนทั้งหมดหยุดทันที',
  },
};

const en: Texts = {
  process_health_data: {
    name: 'Store health data in the app',
    question: 'Allow the app to store health data?',
    why: 'The app needs it to draw charts and work out scores',
    what: 'Heart rate, sleep, activity and what you type in. Nothing leaves this device',
    who: 'Only you',
    where: 'On this device',
    howLong: 'Until you delete it',
    withdraw: 'Profile, then Privacy. One tap turns it off',
    ifWithdrawn: 'The app stops saving new data. Existing values stay until you delete them',
  },
  cloud_sync: {
    name: 'Back up to the cloud',
    question: 'Back up your data to the cloud?',
    why: 'You can restore it when you change or lose your device',
    what: 'The health data in the app, sent over an encrypted connection',
    who: 'Supabase, the app’s database service',
    where: 'Singapore',
    howLong: 'Until you delete it or close the account',
    withdraw: 'Profile, then Privacy. You then choose whether to delete the copy',
    ifWithdrawn: 'Sending stops at once, then the app asks whether to delete the cloud copy',
  },
  cross_border_transfer: {
    name: 'Send data to another country',
    question: 'Allow data to leave Thailand?',
    why: 'The app’s cloud is outside Thailand. This has to be asked separately',
    what: 'The data of the cloud and AI features you turn on',
    who: 'Supabase, and the AI service you choose later',
    where: 'Singapore. The AI service’s country will be named before you turn it on',
    howLong: 'Depends on each service',
    withdraw: 'Profile, then Privacy. Cloud and AI stop together',
    ifWithdrawn: 'Cloud and AI services abroad turn off at once',
  },
  vendor_sdk_server: {
    name: 'Let the SDK contact the maker’s server',
    question: 'Let the maker’s SDK contact its server?',
    why: 'Needed to read LOOP through the official SDK',
    what: 'App name, phone model, device number, version and the band’s MAC address',
    who: 'Veepoo, the SDK’s maker',
    where: 'Not confirmed. We are asking the maker',
    howLong: 'Not confirmed. We are asking the maker',
    withdraw: 'Profile, then Privacy. The LOOP connection stops',
    ifWithdrawn: 'The direct LOOP connection stops. We cannot delete what already reached Veepoo',
  },
  ai_analysis: {
    name: 'Use AI analysis',
    question: 'Let AI help explain your data?',
    why: 'AI writes explanations from summaries worked out on this device',
    what: 'Summary values and what you type. No name, email or minute-by-minute values',
    who: 'No service chosen yet. Its name will appear here before you turn it on',
    where: 'Shown once a service is chosen',
    howLong: 'In the app until you delete it. The service’s own period is shown once chosen',
    withdraw: 'Profile, then Privacy. The app uses template text instead',
    ifWithdrawn: 'Sending stops at once and the chat history on the server is deleted',
  },
  notifications: {
    name: 'Receive notifications',
    question: 'Allow notifications?',
    why: 'The app tells you when your values move away from normal',
    what: 'Nothing leaves this device. The app creates notifications itself',
    who: 'Only you',
    where: 'On this device',
    howLong: 'Until you delete the history',
    withdraw: 'Profile, then Privacy, or turn off one kind at a time',
    ifWithdrawn: 'All notifications stop at once',
  },
};

export const consentText = (purpose: Purpose, language: 'th' | 'en'): ConsentText => ({ th, en })[language][purpose];
