import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { InspectCommands, MajdomoLoopBleEvents } from './MajdomoLoopBle.types';

declare class MajdomoLoopBleModule extends NativeModule<MajdomoLoopBleEvents> {}
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- เติมคำสั่งลงในคลาสด้านบน
interface MajdomoLoopBleModule extends InspectCommands {}

/** เป็น null เมื่อชุดนี้ไม่มีส่วน native เช่น เปิดในเว็บหรือ Expo Go */
export default requireOptionalNativeModule<MajdomoLoopBleModule>('MajdomoLoopBluetoothEngine');
