// แอปอ่านจากสายรัดเท่านั้น โมดูลบลูทูธจึงต้องไม่มีคำสั่งเขียนหรือจับคู่ และยังไม่มี SDK ของผู้ผลิต
// ข้อยกเว้นเดียวคือการขอรับค่าต่อเนื่องจากช่องชีพจรมาตรฐาน 180D/2A37 ในไฟล์เดียว
import { files, finish, matches, read, withoutComments } from './_files.mjs';

const HEART = 'modules/majdomo-loop-ble/src/heartRateChannel.web.ts';
const ASKS_FOR_VALUES = /\bsetCharacteristicNotification\b|\bsetNotifyValue\b|\bstartNotifications\b/;
const WRITES = {
  'เขียนลงสายรัด': /\bwriteCharacteristic\b|\bwriteDescriptor\b|\bwriteValue(With(out)?Response)?\b|\bbeginReliableWrite\b|\.setValue\(/,
  'จับคู่หรือเปลี่ยนค่าเครื่อง': /\bcreateBond\b|\bremoveBond\b|\brequestMtu\b|\bsetPreferredPhy\b/,
  'เรียก SDK ของผู้ผลิต': /\bVPOperateManager\b|\bVPBleSDK\b|\bVPBluetooth|import (com\.veepoo|VeepooBleSDK)/,
};
const native = files(['modules/majdomo-loop-ble'], /\.(swift|kt|java|m|mm|h|gradle|podspec|ts)$/);
const problems = native.flatMap((f) => {
  const code = withoutComments(read(f));
  const rules = f === HEART ? WRITES : { ...WRITES, 'ขอรับค่าต่อเนื่อง': ASKS_FOR_VALUES };
  return Object.entries(rules).flatMap(([name, pattern]) => matches(f, code, pattern).map((at) => `${at} ${name}`));
});
// ไฟล์ที่ได้รับยกเว้นต้องรู้จักเฉพาะสองช่องนี้ และขอรับค่าที่เดียว
const heart = withoutComments(read(HEART));
const channels = (heart.match(/0x[0-9a-f]+|[0-9a-f]{8}-[0-9a-f]{4}-/gi) ?? []).map((id) => id.toLowerCase());
if (String(channels) !== '0x180d,0x2a37') problems.push(`${HEART} ต้องมีเฉพาะช่อง 180D และ 2A37 แต่พบ ${channels.join(', ')}`);
if (heart.match(/startNotifications/g)?.length !== 1) problems.push(`${HEART} ต้องเรียก startNotifications ที่เดียว`);
finish(`โมดูลบลูทูธมีเฉพาะคำสั่งฟังและอ่าน และรับค่าต่อเนื่องเฉพาะชีพจรมาตรฐาน ใน ${native.length} ไฟล์`, problems);
