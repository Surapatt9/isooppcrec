// จุดเดียวในแอปที่ขอรับค่าต่อเนื่องจากสายรัด และขอได้เฉพาะช่องชีพจรมาตรฐานของ Bluetooth SIG
// scripts/check-read-only.mjs ตรวจว่าไฟล์นี้ไม่มีช่องอื่น และไม่มีไฟล์อื่นเรียก startNotifications
const HEART_RATE_SERVICE = 0x180d;
const HEART_RATE_MEASUREMENT = 0x2a37;

/** คืนฟังก์ชันสำหรับหยุดรับค่า */
export async function openHeartRate(server: BluetoothRemoteGATTServer, onValue: (value: DataView) => void): Promise<() => Promise<void>> {
  const channel = await (await server.getPrimaryService(HEART_RATE_SERVICE)).getCharacteristic(HEART_RATE_MEASUREMENT);
  const changed = () => {
    if (channel.value) onValue(channel.value);
  };
  channel.addEventListener('characteristicvaluechanged', changed);
  try {
    await channel.startNotifications();
  } catch (error) {
    channel.removeEventListener('characteristicvaluechanged', changed);
    throw error;
  }
  return async () => {
    channel.removeEventListener('characteristicvaluechanged', changed);
    // สายรัดหลุดไปแล้วก็ถือว่าหยุดแล้ว
    await channel.stopNotifications().catch(() => undefined);
  };
}
