import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { HeartRateCommands, InspectCommands, MajdomoLoopBleEvents } from './MajdomoLoopBle.types';

declare class MajdomoLoopBleModule extends NativeModule<MajdomoLoopBleEvents> {}
interface MajdomoLoopBleModule extends InspectCommands, Partial<HeartRateCommands> {}

/** เป็น null เมื่อชุดนี้ไม่มีส่วน native เช่น เปิดในเว็บหรือ Expo Go */
export default requireOptionalNativeModule<MajdomoLoopBleModule>('MajdomoLoopBluetoothEngine');
