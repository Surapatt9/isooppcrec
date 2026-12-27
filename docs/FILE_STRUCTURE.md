# FILE_STRUCTURE — โครงสร้างไฟล์และหน้าที่ของแต่ละไฟล์

สถานะ: คุณอนุมัติแบบแล้ว ไฟล์ของ Phase 3 เขียนเสร็จ ยกเว้นไฟล์ที่รอด่าน 1 · 26 ธันวาคม 2026

## 1. สรุป

- แอปแบ่งเป็นชั้น หน้าจอ ตัวประมวลผลข้อมูล และส่วนที่คุยกับสายรัดแยกจากกัน แก้ส่วนหนึ่งได้โดยไม่กระทบส่วนอื่น
- แถวที่เขียนว่า Phase 3 มีไฟล์แล้ว แถวของ Phase อื่นคือแผน
- ไฟล์ที่ลงท้ายด้วย `.web.ts` หรือ `.web.tsx` ใช้แทนไฟล์ชื่อเดียวกันเมื่อสร้างเป็น PWA รวมไว้ในหัวข้อ 7.10
- `MajdomoLoopBluetoothEngine` มีครบ 5 โมดูลที่ขอ ตรรกะอยู่ใน TypeScript ชุดเดียว ส่วนที่คุยกับบลูทูธเขียนด้วย Swift และ Kotlin (หัวข้อ 4)
- ส่วนรับและแปลงข้อมูลจาก LOOP มี 13 ไฟล์ และ**จะไม่เขียนจนกว่าจะผ่านด่าน 1–3** อีก 5 ไฟล์เริ่มได้หลังผ่านด่าน 1
- ชื่อไฟล์ของ Phase ถัดไปปรับได้ตอนเขียนจริง แต่กฎ 6 ข้อในหัวข้อ 3 ต้องคงไว้

ถ้าไม่มีเวลาอ่านทั้งหมด ให้อ่านหัวข้อ 3 และ 4 ส่วนหัวข้อ 6–8 ไว้เปิดหาทีละไฟล์

## 2. ภาพรวมโฟลเดอร์

```text
isoop/
├─ app.config.ts, package.json …   ค่าตั้งของโปรเจกต์
├─ design/tokens.json              สี ขนาด และระยะ (มีแล้ว)
├─ docs/                           เอกสาร (มีแล้ว)
├─ src/
│  ├─ app/                         หน้าจอและเส้นทาง
│  ├─ queries/                     ทางเดียวที่หน้าจอใช้ดึงและบันทึกข้อมูล
│  ├─ ui/  charts/  i18n/          ชิ้นส่วนหน้าจอ กราฟ และข้อความ
│  ├─ devices/                     MajdomoLoopBluetoothEngine
│  ├─ platforms/                   Apple Health, Health Connect, Strava
│  ├─ engine/                      ตรวจค่า แปลงหน่วย กันซ้ำ เลือกแหล่งหลัก
│  ├─ analytics/  alerts/          คะแนน แนวโน้ม และการแจ้งเตือน
│  ├─ ai/  reports/                คำอธิบายจาก AI รายงาน และไฟล์ส่งออก
│  ├─ privacy/  cloud/             ความยินยอม การลบ บัญชี และสำรองบนคลาวด์
│  ├─ background/                  งานที่ทำขณะแอปอยู่เบื้องหลัง
│  └─ db/                          ฐานข้อมูลเข้ารหัสในมือถือ
├─ public/                         หน้าเว็บ ไอคอน และ manifest ของ PWA
├─ modules/majdomo-loop-ble/       ส่วน Swift และ Kotlin ของบลูทูธ
├─ modules/private-storage/        กันฐานข้อมูลออกจากการสำรองของ iCloud
├─ plugins/                        ค่าตั้งเพิ่มตอนสร้างโฟลเดอร์ ios และ android
├─ supabase/                       ฐานข้อมูลบนคลาวด์และโค้ดฝั่งเซิร์ฟเวอร์
├─ scripts/                        การตรวจก่อนรวมโค้ด
└─ tests/                          การทดสอบ
```

- หน้าจออยู่ใน `src/app/` ตาม[แม่แบบของ Expo ตั้งแต่ SDK 55](https://docs.expo.dev/router/reference/src-directory/) ร่างใน Phase 1 วางไว้นอก `src/`
- โฟลเดอร์ `ios/` และ `android/` ชั้นนอกสุด[สร้างอัตโนมัติจากค่าตั้ง](https://docs.expo.dev/workflow/continuous-native-generation/) ไม่แก้ด้วยมือและไม่เก็บในที่เก็บโค้ด
- ไฟล์ SDK ของผู้ผลิตอยู่ใน `modules/majdomo-loop-ble/vendor/` เฉพาะในเครื่องนักพัฒนา จะไม่ใส่ในที่เก็บโค้ดสาธารณะจนกว่าจะผ่านด่าน 3

## 3. กฎว่าใครเรียกใครได้

```mermaid
flowchart TB
  S["หน้าจอ: app, ui, charts"] --> Q["queries"]
  Q --> D["devices"]
  Q --> P["platforms"]
  Q --> X["analytics, alerts, reports, ai"]
  Q --> V["privacy, cloud"]
  Q --> E["engine"]
  D --> N["โมดูล Swift และ Kotlin"]
  D --> E
  P --> E
  E --> B[("db")]
  X --> B
  V --> B
```

1. **หน้าจอไม่แตะฐานข้อมูล บลูทูธ หรือเครือข่ายเอง** ทุกอย่างผ่าน `src/queries/`
2. **ระเบียนสุขภาพเข้าได้ทางเดียว** คือ `src/engine/ingest.ts` ไม่ว่ามาจาก LOOP แพลตฟอร์ม กรอกเอง หรือคำนวณ
3. **ข้อมูลสุขภาพออกได้เฉพาะไฟล์ในตารางด้านล่าง** ไฟล์ที่ต้องใช้ความยินยอมจะถาม `src/privacy/consents.ts` ทุกครั้งก่อนส่ง
4. **คำสั่งถึงสายรัดผ่าน SDK ต้องอยู่ในรายชื่อ `AllowedCommands`** ซึ่งไม่มีคำสั่งอันตราย 4 อย่างใน DEVICE_INTEGRATION หัวข้อ 6
5. **สูตรใน `src/analytics/` ไม่อ่านฐานข้อมูลเอง** รับค่าเข้าแล้วคืนผล จึงทดสอบได้โดยไม่ต้องมีมือถือหรือสายรัด
6. **ค่าจำลองอยู่ได้เฉพาะใน `mockAdapter.ts`** ชุดที่เผยแพร่ต้องไม่มีไฟล์นี้

`eslint.config.js` บังคับข้อ 1–3 โดยอัตโนมัติ ส่วนข้อ 4 และ 6 ตรวจด้วยสคริปต์ในหัวข้อ 8

| ปลายทาง | ไฟล์ที่ส่ง | ต้องมีก่อนส่ง |
|---|---|---|
| คลาวด์ของแอป | `src/cloud/cloudSync.ts` | ความยินยอม `cloud_sync` และ `cross_border_transfer` |
| บริการ AI | `src/ai/gateway.ts` | ความยินยอม `ai_analysis` และ `cross_border_transfer` |
| Strava | `src/platforms/strava/upload.ts` | เชื่อมบัญชี และกดยืนยันก่อนส่ง |
| Apple Health, Health Connect | `appleHealth/write.ts`, `healthConnect/write.ts` | สิทธิ์เขียนของระบบ ข้อมูลยังอยู่ในมือถือ |
| ไฟล์ที่ผู้ใช้ส่งออก | `exportCsv.ts`, `exportPdf.ts`, `backupFile.ts` | ผู้ใช้กดเองทุกครั้ง |

**SDK ของ Veepoo ติดต่อเซิร์ฟเวอร์ของผู้ผลิตเองได้** จึงเปิดได้ก็ต่อเมื่อมีความยินยอม `vendor_sdk_server` เท่าที่ตรวจยังไม่พบค่าสุขภาพในคำขอนั้น แต่ยังไม่ได้ดักดูการส่งจริง (SECURITY_POLICY หัวข้อ 2)

## 4. MajdomoLoopBluetoothEngine

### 4.1 โมดูล 5 ส่วนที่ขอ

| โมดูล | TypeScript | โหมดตรวจสอบ | โหมด SDK | เริ่มเมื่อ |
|---|---|---|---|---|
| Device Scanner | `deviceScanner.ts` | `LoopScanner` | `VeepooSession` | Phase 3 |
| Device Connector | `deviceConnector.ts` | `LoopConnector`, `ReconnectTimer` | `VeepooSession`, `ReconnectTimer` | Phase 3 |
| GATT Service Explorer | `gattServiceExplorer.ts` | `GattExplorer` | ไม่ใช้ | Phase 3 |
| Device Manager | `deviceManager.ts`, `capabilities.ts` | ไม่ใช้ | `VeepooSession`, `VeepooReader` | Phase 3 แบตเตอรี่ Phase 4 |
| Data Receiver | `dataReceiver.ts`, `veepoo/` | ไม่ใช้ | `VeepooReader`, `RawInbox` | Phase 4 หลังผ่านด่าน 1–3 |

- **โหมดตรวจสอบ** ใช้บลูทูธของระบบโดยตรงและอ่านอย่างเดียว ใช้หาคำตอบของด่าน 1 จึงไม่ต้องรอด่านใด และโมดูล build ได้แม้ไม่มีไฟล์ SDK
- **โหมด SDK** ให้ SDK ของผู้ผลิตจัดการบลูทูธเอง ส่วนนี้เริ่มหลังผ่านด่าน 1
- `CommandQueue` กันไม่ให้สองโหมดเปิดพร้อมกัน

### 4.2 สิ่งที่ขอสำหรับ iOS และ Android

| ที่ขอ | iOS | Android |
|---|---|---|
| ระบบบลูทูธ ค้นหา และเชื่อมต่อ | Core Bluetooth ผ่าน `CBCentralManager` ใน `BluetoothAccess.swift` | Android BLE ใน `LoopScanner.kt`, `LoopConnector.kt` |
| สิทธิ์ | ข้อความใน `app.config.ts` และการขอใน `BluetoothAccess.swift` | `AndroidManifest.xml`, `BluetoothAccess.kt` |
| บลูทูธเปิดหรือปิด | `BluetoothAccess.swift` | `BluetoothAccess.kt` |
| วงจรการเชื่อมต่อ | `LoopConnector.swift` | `LoopConnector.kt` |
| ผลตอบกลับของ GATT | `GattExplorer.swift` | `GattExplorer.kt` รับ GATT callback แล้วส่งเข้า `CommandQueue.kt` ทีละรายการ |
| ทำงานเบื้องหลัง | โหมด `bluetooth-central` ใน `app.config.ts` และการกู้คืนสถานะใน `BluetoothAccess.swift` | `LoopConnectionService.kt` |

**สิทธิ์บน Android ต่างกันตามรุ่น** Android 12 ขึ้นไปขอ `BLUETOOTH_SCAN` และ `BLUETOOTH_CONNECT` ส่วน Android 8–11 ต้องขอ[สิทธิ์ตำแหน่งเพื่อค้นหาอุปกรณ์บลูทูธ](https://developer.android.com/develop/connectivity/bluetooth/bt-permissions) เพราะผลค้นหาอาจใช้เดาตำแหน่งได้ แอปไม่เก็บตำแหน่ง และหน้าขอสิทธิ์ต้องบอกเหตุผลนี้

### 4.3 ความปลอดภัยและความเสถียร 10 ข้อ

| ที่ขอ | อยู่ที่ไฟล์ |
|---|---|
| Secure Device Connection | `deviceManager.ts` รับเฉพาะเครื่องที่จับคู่ และ `AllowedCommands` |
| Permission Management | `BluetoothAccess` |
| Secure Data Storage | `RawInbox`, `src/db/open.ts`, `src/db/key.ts` |
| Connection Timeout | `LoopConnector`, `CommandQueue` |
| Error Handling | `connectionErrors.ts` |
| Retry Mechanism | `deviceConnector.ts`, `ReconnectTimer` |
| Duplicate Prevention | `src/engine/dedupe.ts` สำหรับข้อมูล และ `deviceScanner.ts` สำหรับรายการอุปกรณ์ |
| Data Integrity Validation | `src/engine/validate.ts` |
| Logging | `src/privacy/safeLog.ts`, `src/db/diagnosticLogs.ts` |
| User Consent | `src/privacy/consents.ts` ถามก่อนเก็บข้อมูลสุขภาพและก่อนเปิด SDK |

### 4.4 `src/devices/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `MajdomoLoopBluetoothEngine.ts` | ทางเข้าเดียวของงานบลูทูธ รวม 5 โมดูล เลือกโหมด และถามความยินยอมก่อนเปิด SDK | Phase 3 |
| `deviceScanner.ts` | เริ่มและหยุดค้นหา กรองด้วย `0xF8F8` (เฉพาะแอป native เบราว์เซอร์แสดงทุกเครื่อง) รวมรายการซ้ำ ส่งชื่อกับความแรงสัญญาณให้หน้าจอ | Phase 3 |
| `deviceConnector.ts` | เชื่อม ยกเลิก กันการเชื่อมซ้อน และกำหนดรอบต่อใหม่ 5, 15, 60 วินาที | Phase 3 |
| `gattServiceExplorer.ts` | จัดผลสำรวจเป็นรายการ service, characteristic และคุณสมบัติ แล้วบันทึกลง `diagnostic_logs` | Phase 3 |
| `deviceManager.ts` | เครื่องที่จับคู่ไว้ เฟิร์มแวร์ แบตเตอรี่ รองรับหลายเครื่อง และไม่รับข้อมูลจากเครื่องที่ไม่ได้จับคู่ เก็บรหัสของสายรัดใน Keychain หรือ Keystore | Phase 3 |
| `dataReceiver.ts` | ย้ายผลดิบจากกล่องรับเข้า `raw_device_samples` แล้วส่งให้ `veepoo/` และ `src/engine/ingest.ts` | Phase 4 หลังผ่านด่าน 1–3 |
| `connectionState.ts` | สถานะ 9 แบบและการเปลี่ยนที่อนุญาต คำว่า "เชื่อมต่อแล้ว" มีเฉพาะ Ready กับ Syncing | Phase 3 |
| `capabilities.ts` | สถานะข้อมูล 16 ชนิดต่อเครื่องและเฟิร์มแวร์ เริ่มตาม DATA_AVAILABILITY และเป็น CONFIRMED ได้เมื่อมีหลักฐานเท่านั้น | Phase 3 |
| `connectionErrors.ts` | แปลงรหัสข้อผิดพลาดเป็นสาเหตุและวิธีแก้ที่หน้าจอใช้ | Phase 3 |
| `historyPlan.ts` | เลือกวันและช่วง 5 นาทีที่ต้องอ่าน โดยอ่านช่วงสุดท้ายซ้ำหนึ่งครั้ง | Phase 4 หลังผ่านด่าน 1–3 |
| `adapters/deviceAdapter.ts` | คำสั่ง 7 อย่างที่อุปกรณ์ทุกยี่ห้อต้องตอบ | Phase 3 |
| `adapters/veepooAdapter.ts` | ตอบคำสั่งทั้ง 7 ด้วย SDK ของ Veepoo | Phase 4 หลังผ่านด่าน 1–3 |
| `heartRate.ts` | ถอดค่าชีพจรจากช่องมาตรฐาน `180D/2A37` และบอกว่าสายรัดมีช่องนี้หรือไม่ | Phase 3 |
| `liveHeartRate.ts` | วัดสด เอาค่าเก่าออก บันทึกนาทีละหนึ่งค่า และวัดต่อเมื่อเชื่อมใหม่ได้ | Phase 3 |
| `adapters/mockAdapter.ts` | อุปกรณ์จำลองสำหรับทดสอบ ทุกค่าติดป้าย "ข้อมูลจำลอง" และไม่อยู่ในชุดเผยแพร่ | Phase 3 |
| `veepoo/noDataValues.ts` | บอกว่าช่องใดใช้ `0` หรือ `255` แทนไม่มีข้อมูล ให้ `src/engine/validate.ts` ใช้ | Phase 4 หลังผ่านด่าน 1–3 |
| `veepoo/mapSlots.ts` | แปลงข้อมูลราย 5 นาที เช่น ชีพจร ก้าว และออกซิเจน เป็นรูปแบบกลาง | Phase 4 หลังผ่านด่าน 1–3 |
| `veepoo/mapSleep.ts` | แปลงรหัสระยะการนอน แยกตารางแบบปกติกับแบบละเอียด | Phase 4 หลังผ่านด่าน 1–3 |
| `veepoo/mapRr.ts` | แปลงช่วงห่างการเต้นให้ `src/analytics/hrv.ts` คำนวณ | Phase 4 หลังผ่านด่าน 1–3 |

### 4.5 `modules/majdomo-loop-ble/`

**ไฟล์ของโมดูล**

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `expo-module.config.json` | บอก Expo ว่าโมดูลมีฝั่ง iOS และ Android | Phase 3 |
| `index.ts` | ส่งออกโมดูลให้ `src/devices/` ใช้ | Phase 3 |
| `src/MajdomoLoopBleModule.ts` | โหลดส่วน native ที่ลงทะเบียนในชื่อ `MajdomoLoopBluetoothEngine` | Phase 3 |
| `src/MajdomoLoopBle.types.ts` | ชนิดของคำสั่ง ผลลัพธ์ และเหตุการณ์ที่ส่งข้ามระหว่าง TypeScript กับ native | Phase 3 |
| `ios/MajdomoLoopBle.podspec` | วิธี build ฝั่ง iOS และผูก SDK เมื่อมีไฟล์ใน `vendor/` | Phase 3 |
| `android/build.gradle` | วิธี build ฝั่ง Android และผูก SDK เมื่อมีไฟล์ใน `vendor/` | Phase 3 |
| `android/src/main/AndroidManifest.xml` | สิทธิ์บลูทูธแยกตามรุ่นของ Android | Phase 3 |

**ไฟล์คู่ Swift และ Kotlin** ชื่อเดียวกันทั้งสองระบบ ฝั่ง iOS อยู่ใน `ios/` ฝั่ง Android อยู่ใน `android/src/main/java/expo/modules/majdomoloopble/`

| ชื่อไฟล์ (`.swift` และ `.kt`) | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `MajdomoLoopBleModule` | รับคำสั่งจาก TypeScript และส่งเหตุการณ์กลับ | Phase 3 |
| `core/BluetoothAccess` | ขอสิทธิ์ และบอกว่าบลูทูธเปิดหรือปิด ฝั่ง iOS ถือ `CBCentralManager` ตัวเดียวของโหมดตรวจสอบ | Phase 3 |
| `core/CommandQueue` | คิวเดียว ทำทีละคำสั่ง มีเวลาหมดอายุ และเปิดได้ครั้งละหนึ่งโหมด | Phase 3 |
| `core/ReconnectTimer` | นับรอบต่อใหม่ตามที่ `deviceConnector.ts` กำหนด อยู่ฝั่ง native เพราะส่วน TypeScript อาจหยุดเมื่อแอปอยู่เบื้องหลัง | Phase 3 |
| `core/RawInbox` | กล่องรับผลดิบแบบเข้ารหัส บันทึกทันทีแม้ส่วน TypeScript ไม่ทำงาน | Phase 4 หลังผ่านด่าน 1–3 |
| `inspect/LoopScanner` | ค้นหาและอ่านสิ่งที่เครื่องประกาศ: ชื่อ ความแรงสัญญาณ รหัสผู้ผลิต | Phase 3 |
| `inspect/LoopConnector` | เชื่อมเพื่อตรวจสอบ ยกเลิก และหยุดเมื่อหมดเวลา | Phase 3 |
| `inspect/GattExplorer` | อ่าน service, characteristic, คุณสมบัติ และค่าที่เปิดให้อ่าน **ไม่มีคำสั่งเขียน และไม่สมัครรับ Notify** | Phase 3 |
| `inspect/HeartRateChannel` (iOS เท่านั้น) | รับชีพจรสดจาก `180D/2A37` เมื่อผู้ใช้กดวัด คู่กับ `heartRateChannel.web.ts` ของเว็บ ฝั่ง Android ยังไม่ได้เขียน | Phase 3 |
| `sdk/AllowedCommands` | รายชื่อคำสั่ง SDK ที่เรียกได้ ไม่มีอัปเดตเฟิร์มแวร์ ล้างข้อมูล ปิดเครื่อง และเปลี่ยนรหัสผ่าน | Phase 3 หลังผ่านด่าน 1 |
| `sdk/VeepooSession` | เปิด SDK ค้นหาและเชื่อมผ่าน SDK ยืนยันรหัส อ่านเลขอุปกรณ์กับรายการฟังก์ชัน ใช้ตัดสินด่าน 2 | Phase 3 หลังผ่านด่าน 1 |
| `sdk/VeepooReader` | อ่านย้อนหลัง แบตเตอรี่ และวัดสด แล้วเขียนลงกล่องรับ | Phase 4 หลังผ่านด่าน 1–3 |
| `core/LoopConnectionService` (Android เท่านั้น) | Foreground service ชนิด `connectedDevice` ให้เชื่อมต่อค้างได้เมื่อปิดหน้าจอ | Phase 4 |

### 4.6 ไฟล์ที่ต้องรอด่าน 1–3

`devices/dataReceiver.ts`, `devices/historyPlan.ts`, `devices/adapters/veepooAdapter.ts`, `devices/veepoo/noDataValues.ts`, `devices/veepoo/mapSlots.ts`, `devices/veepoo/mapSleep.ts`, `devices/veepoo/mapRr.ts`, `RawInbox`, `VeepooReader`, `db/rawSamples.ts`, `tests/devices/veepooMapping.test.ts`

`RawInbox` และ `VeepooReader` มีอย่างละสองไฟล์ (iOS และ Android) รวมเป็น 13 ไฟล์ ทั้งหมดต้องรู้รูปแบบข้อมูลจริงและต้องมีสิทธิ์ใช้ SDK ก่อน ระหว่างรอ ข้อมูลเข้าแอปได้จากการกรอกเอง Apple Health และ Health Connect

## 5. เส้นทางข้อมูลและรูปแบบระเบียน

### 5.1 12 ขั้นที่ขออยู่ที่ไฟล์ใด

| ขั้น | ไฟล์ |
|---|---|
| MAJDOMO LOOP | สายรัด วัดและเก็บค่าไว้ในตัว |
| Bluetooth BLE | `VeepooSession`, `VeepooReader` |
| Device Integration Layer | `MajdomoLoopBluetoothEngine.ts`, `deviceAdapter.ts`, `CommandQueue` |
| GATT Service Handler | อยู่ใน SDK ของผู้ผลิต โหมดตรวจสอบใช้ `GattExplorer` |
| Protocol Parser | อยู่ใน SDK ของผู้ผลิต เราเขียนเฉพาะตัวแปลงผลลัพธ์ใน `src/devices/veepoo/` |
| *(เพิ่ม)* กล่องรับข้อมูลดิบ | `RawInbox`, `dataReceiver.ts`, `src/db/rawSamples.ts` |
| Data Validation | `src/engine/validate.ts` |
| Unit Normalization | `src/engine/normalize.ts` |
| Duplicate Detection | `src/engine/dedupe.ts` |
| Health Data Engine | `src/engine/ingest.ts`, `src/engine/sourcePriority.ts`, `src/engine/dailySummary.ts` |
| Database | `src/db/healthRecords.ts` |
| isoop Dashboard | `src/queries/` และ `src/app/` |
| AI Health Intelligence | `src/analytics/` และ `src/ai/` |

### 5.2 12 ช่องที่ทุกระเบียนต้องมี

| ช่องที่ขอ | คอลัมน์ | หมายเหตุ |
|---|---|---|
| Record ID | `id` | สร้างในมือถือ |
| Device ID | `device_id` | ต้องมีเมื่อค่ามาจากอุปกรณ์ |
| Data Type | `data_type` | |
| Value | `value` | ค่าที่มีหลายส่วน เช่น ความดัน อยู่ในคอลัมน์เฉพาะของตารางนั้น |
| Unit | `unit` | หน่วยกลาง ยกเว้นน้ำตาลที่เก็บหน่วยเดิม |
| Timestamp | `measured_at`, `measured_end_at` | เก็บเป็น UTC |
| Timezone | `timezone`, `source_local_time` | เขตเวลา เช่น Asia/Bangkok และเวลาดิบตามนาฬิกาเครื่อง |
| Source | `origin`, `source_platform`, `source_app` | แยกค่าจากอุปกรณ์ แพลตฟอร์ม กรอกเอง และคำนวณ |
| Connection Method | `connection_method` | เช่น `ble_sdk`, `healthkit`, `manual` |
| Data Quality | `data_quality`, `validation_status` | |
| Sync Status | `sync_status` | |
| Created At | `created_at`, `imported_at`, `updated_at` | |

`record.ts` กำหนดช่องเหล่านี้ในแอป ส่วนกฎในฐานข้อมูลอยู่ใน DATABASE_SCHEMA

### 5.3 `src/engine/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `ingest.ts` | ทางเข้าเดียวของระเบียนใหม่ทุกแหล่ง เรียกตรวจ แปลงหน่วย กันซ้ำ แล้วบันทึกเป็นชุดเดียว ไม่บันทึกถ้าผู้ใช้ยังไม่ยินยอมให้เก็บข้อมูลสุขภาพ | Phase 3 |
| `record.ts` | รูปแบบระเบียนกลางและค่าที่แต่ละช่องรับได้ ตรงกับ `private.record_template` | Phase 3 |
| `validate.ts` | ตัดค่าที่หมายถึงไม่มีข้อมูล ตรวจช่วงค่าและเวลา ค่าน่าสงสัยเก็บไว้แต่ไม่นำไปคำนวณ | Phase 3 |
| `normalize.ts` | แปลงเป็นหน่วยกลาง เติมเขตเวลา และเก็บเวลาดิบไว้ | Phase 3 |
| `dedupe.ts` | สร้าง `dedupe_key` และยอมให้เฉพาะเวอร์ชันใหม่กว่าทับของเดิม | Phase 3 |
| `sourcePriority.ts` | เลือกแหล่งหลักหนึ่งแหล่งต่อชนิดต่อช่วงเวลา ไม่บวกหรือเฉลี่ยข้ามแหล่ง | Phase 3 |
| `dailySummary.ts` | รวมค่ารายวันจากแหล่งหลัก | Phase 3 |
| `scores.ts` | คิดคะแนนของวันที่ข้อมูลเปลี่ยน แล้วบันทึกเป็นระเบียน "คำนวณ" พร้อมระเบียนต้นทาง | Phase 3 |
| `time.ts` | เวลา UTC เขตเวลา และขอบของวัน | Phase 3 |
| `ids.ts` | รหัสระเบียนแบบเรียงตามเวลา | Phase 3 |
| `gaps.ts` | หาช่วงที่ข้อมูลขาดและบันทึกใน `sync_history` โดยไม่เติมตัวเลขแทน | Phase 4 |

### 5.4 `src/db/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `open.ts` | เปิดฐานข้อมูล ตรวจก่อนว่าชุด build นี้มี SQLCipher ถ้าไม่มีให้หยุด ไม่บันทึกแบบไม่เข้ารหัส | Phase 3 |
| `key.ts` | สร้างกุญแจครั้งแรกและเก็บใน Keychain หรือ Keystore แบบไม่ย้ายไปเครื่องอื่น | Phase 3 |
| `migrate.ts` | อัปเกรดโครงสร้างทีละเวอร์ชัน | Phase 3 |
| `migrations/0001_init.ts` | ตารางชุดเดียวกับ DATABASE_SCHEMA และตารางเฉพาะในเครื่อง 4 ตาราง | Phase 3 |
| `healthRecords.ts` | อ่านและบันทึกระเบียนสุขภาพทุกชนิด | Phase 3 |
| `profile.ts` | โปรไฟล์ เป้าหมาย หน่วย และแหล่งข้อมูลหลัก | Phase 3 |
| `devices.ts` | อุปกรณ์ ความสามารถ และประวัติการเชื่อมต่อ | Phase 3 |
| `diagnosticLogs.ts` | บันทึกการตรวจสอบ ไม่มีค่าสุขภาพ | Phase 3 |
| `consents.ts` | ประวัติความยินยอมและคำขอลบหรือส่งออก เพิ่มได้แต่แก้ย้อนหลังไม่ได้ | Phase 3 |
| `syncLog.ts` | ประวัติการซิงก์และคิวที่รอส่ง | Phase 3 |
| `changes.ts` | บอกหน้าจอว่าตารางใดเปลี่ยน | Phase 3 |
| `localState.ts` | ค่าเล็กที่ใช้เฉพาะเครื่องนี้ เช่น ผ่านหน้าเริ่มใช้งานแล้ว | Phase 3 |
| `backup.ts` | คัดลอกข้อมูลไปยังและจากไฟล์สำรองที่เข้ารหัส | Phase 3 |
| `rawSamples.ts` | ผลดิบจาก SDK | Phase 4 หลังผ่านด่าน 1–3 |
| `platforms.ts` | สถานะแพลตฟอร์ม รายการที่ส่งออกแล้ว และแคช Strava | Phase 4 |
| `insights.ts` | บทวิเคราะห์ รายงาน และบทสนทนา | Phase 5 |
| `alerts.ts` | การแจ้งเตือนที่ผ่านมา | Phase 6 |

**ทำไมต้องตรวจ SQLCipher ก่อน** ถ้าชุด build ไม่มี SQLCipher คำสั่งใส่กุญแจจะ[ไม่แจ้งข้อผิดพลาด แต่บันทึกข้อมูลแบบไม่เข้ารหัส](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/#sqlcipher)

**ตารางใดอยู่ที่ไฟล์ใด** ครบ 31 ตารางที่ซิงก์ได้ และ 4 ตารางที่อยู่ในมือถือเท่านั้น

| ไฟล์ใน `src/db/` | ตาราง |
|---|---|
| `healthRecords.ts` | `heart_rate_records`, `hrv_records`, `ecg_records`, `sleep_records`, `sleep_stage_segments`, `activity_records`, `workout_records`, `spo2_records`, `blood_pressure_records`, `blood_glucose_records`, `body_metrics`, `other_vital_records`, `recovery_records`, `score_records` |
| `profile.ts` | `users`, `user_profiles`, `user_preferences` |
| `devices.ts` | `devices`, `device_capabilities`, `device_connections` |
| `diagnosticLogs.ts` | `diagnostic_logs` |
| `consents.ts` | `consents`, `data_requests` |
| `syncLog.ts` | `sync_history`, `sync_queue` |
| `localState.ts` | `local_state` |
| `rawSamples.ts` | `raw_device_samples` |
| `platforms.ts` | `platform_connections`, `export_links`, `strava_activity_cache` |
| `insights.ts` | `health_insights`, `ai_reports`, `ai_conversations`, `ai_messages` |
| `alerts.ts` | `health_alerts` |

## 6. หน้าจอ

### 6.1 `src/app/`

`…/` ย่อมาจาก `(tabs)/(home,health,history)/` และจะเพิ่ม `ai` ใน Phase 5

| # | หน้าจอ | ไฟล์ใน `src/app/` | ใช้ข้อมูลผ่าน | เริ่มเมื่อ |
|---|---|---|---|---|
| 1 | Onboarding | `onboarding.tsx` | `usePrivacy`, `useSettings`, `useManualEntry` | Phase 3 |
| 2 | Login / Register | `login.tsx` | `useAccount` | Phase 3 |
| 3 | Home Dashboard | `(tabs)/(home)/index.tsx` | `useToday`, `useDevice`, `useManualEntry`, `useInsights`, `useAlerts` | Phase 3 |
| 4 | Health Overview | `(tabs)/(health)/health.tsx` | `useToday`, `useMetric`, `useDevice`, `useManualEntry`, `useAlerts` | Phase 3 |
| 5 | Heart Rate | `…/heart-rate.tsx` | `useMetric` | Phase 3 |
| 6 | HRV | `…/hrv.tsx` | `useMetric` | Phase 4 |
| 7 | ECG | `…/ecg.tsx` | `useEcg` | Phase 4 |
| 8 | Sleep | `…/sleep.tsx` | `useSleep`, `useManualEntry` | Phase 3 |
| 9 | Recovery | `…/recovery.tsx` | `useRecovery` | Phase 4 |
| 10 | Activity | `…/activity.tsx` | `useActivity`, `useSettings`, `useManualEntry` | Phase 3 |
| 11 | Blood Glucose | `…/glucose.tsx` | `useMetric`, `useSettings`, `useManualEntry` | Phase 3 |
| 12 | Body Analysis | `…/body.tsx` | `useMetric`, `useSettings`, `useManualEntry` | Phase 3 |
| 13 | AI Health Center | `…/ai.tsx` | `useInsights`, `usePrivacy` | Phase 5 |
| 14 | AI Chat | `chat.tsx` | `useChat` | Phase 5 |
| 15 | Health Reports | `…/reports.tsx` | `useReports` | Phase 5 |
| 16 | Health History | `…/history.tsx` | `useHistory` | Phase 3 |
| 17 | Connected Platforms | `platforms.tsx` | `usePlatforms`, `useDevice` | Phase 4 |
| 18 | Device Management | `device/index.tsx` | `useDevice`, `usePrivacy`, `useSync` | Phase 3 ตรวจสอบ, 4 ซิงก์ |
| 19 | Sync Center | `sync.tsx` | `useSync` | Phase 4 |
| 20 | Notifications | `notifications.tsx` | `useAlerts` | Phase 6 |
| 21 | Settings | `settings.tsx` | `useSettings` | Phase 3 |
| 22 | Privacy & Security | `privacy.tsx` | `usePrivacy`, `useAccount` | Phase 3 |
| – | โปรไฟล์ | `(tabs)/profile.tsx` | `useAccount`, `useSettings`, `useMetric`, `useDevice`, `usePlatforms`, `useSync`, `useAlerts` | Phase 3 |
| – | ขอความยินยอม | `consent/[purpose].tsx` | `usePrivacy` | Phase 3 |
| – | เชื่อม LOOP ครั้งแรก | `device/setup.tsx` | `useDevice`, `usePrivacy` | Phase 3 |
| – | ตรวจสอบอุปกรณ์ | `device/diagnostics.tsx` | `useDiagnostics` | Phase 3 |

**ส่วนที่ยังไม่ถึง Phase จะยังไม่ขึ้นบนจอ** เพื่อไม่ให้มีปุ่มที่กดแล้วไม่ทำงานระหว่างทาง เช่น หน้าหลักเริ่ม Phase 3 แต่การ์ด AI ขึ้นใน Phase 5 และการแจ้งเตือนใน Phase 6 กฎนี้ใช้กับแท็บและปุ่มที่พาไปหน้าของ Phase หลังด้วย เมนูล่างจึงมี 4 แท็บจนถึง Phase 5

**ไฟล์ที่ไม่ใช่หน้าจอ**

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `_layout.tsx` | เปิดฐานข้อมูล โหลดตัวอักษร ตั้งธีม ล็อกแอป และพาไป Onboarding เมื่อเปิดครั้งแรก | Phase 3 |
| `(tabs)/_layout.tsx` | เมนูล่าง ตอนนี้ 4 แท็บ แท็บ AI เพิ่มใน Phase 5 | Phase 3 |
| `…/_layout.tsx` | ลำดับหน้าภายในแต่ละแท็บ และหน้าแรกของแท็บนั้น | Phase 3 |
| `+native-intent.tsx` | ลิงก์ที่เปิดแอปจากภายนอก เช่น กลับจากหน้าอนุญาตของ Strava | Phase 4 ถ้า Strava อนุมัติ |
| `+not-found.tsx` | หน้าที่ไม่มีอยู่ พร้อมปุ่มกลับหน้าหลัก | Phase 3 |

**ทำไมชื่อโฟลเดอร์จึงยาว** หน้าค่าสุขภาพเปิดได้จากหลายแท็บ [การเขียนแบบนี้](https://docs.expo.dev/router/advanced/shared-routes/)ใช้ไฟล์เดียวร่วมกันได้ เมนูล่างยังอยู่ และปุ่มย้อนกลับพากลับหน้าที่มา ตรงกับ SCREEN_SPEC หัวข้อ 3 หน้าแรกของแท็บหน้าหลักและสุขภาพอยู่ในโฟลเดอร์ของตัวเอง เพราะถ้าใช้ร่วมกันด้วย ที่อยู่ `/` จะเปิดผิดแท็บ

### 6.2 `src/queries/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `useToday.ts` | ค่าของวันนี้ คะแนน เป้าหมาย และความใหม่ของข้อมูล | Phase 3 |
| `useMetric.ts` | ค่าและกราฟย้อนหลังของข้อมูลหนึ่งชนิด พร้อมหน่วย เวลา และที่มา | Phase 3 |
| `useSleep.ts` | หนึ่งคืนและย้อนหลัง 7, 30, 90 คืน | Phase 3 |
| `useActivity.ts` | ก้าว เวลาขยับตัว พลังงาน และการออกกำลังกาย | Phase 3 |
| `useManualEntry.ts` | บันทึก แก้ และลบค่าที่กรอกเอง | Phase 3 |
| `useHistory.ts` | ค้นหา กรอง เทียบช่วงเวลา และส่งออก | Phase 3 |
| `useDevice.ts` | ค้นหา เชื่อม ยกเลิก และสถานะสดของสายรัด | Phase 3 |
| `useDiagnostics.ts` | ผลสำรวจ GATT ด่าน 1–4 และไฟล์ผลตรวจที่ปิดบัง MAC | Phase 3 |
| `useAccount.ts` | การเข้าสู่ระบบและข้อมูลบัญชี | Phase 3 |
| `useSettings.ts` | ข้อมูลส่วนตัว ธีม หน่วย เป้าหมาย ภาษา และแหล่งหลัก | Phase 3 |
| `usePrivacy.ts` | ความยินยอม ล็อกแอป ส่งออก และลบ | Phase 3 |
| `useStartup.ts` | เปิดฐานข้อมูล ตั้งภาษา ล็อก และลบข้อมูลครบอายุเมื่อเปิดแอป | Phase 3 |
| `useLive.ts` | อ่านข้อมูลในเครื่อง และอ่านใหม่เองเมื่อข้อมูลเปลี่ยน | Phase 3 |
| `useRecovery.ts` | คะแนน ส่วนประกอบ และจำนวนคืนที่เก็บได้ | Phase 4 |
| `useEcg.ts` | รายการบันทึก ECG จากเครื่องวัดจริง | Phase 4 |
| `usePlatforms.ts` | สถานะและปุ่มของแต่ละแพลตฟอร์ม | Phase 4 |
| `useSync.ts` | ความคืบหน้า ประวัติ ช่วงที่ข้อมูลขาด และสวิตช์ซิงก์อัตโนมัติ | Phase 4 |
| `useInsights.ts` | บทวิเคราะห์ แนวโน้ม และความสัมพันธ์ | Phase 5 |
| `useChat.ts` | บทสนทนาและข้อมูลที่ใช้ตอบ | Phase 5 |
| `useReports.ts` | สร้าง ดู และตั้งเวลารายงาน | Phase 5 |
| `useAlerts.ts` | รายการเตือนและการตั้งค่า | Phase 6 |

### 6.3 `src/ui/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `tokens.ts` | อ่านสี ขนาด และระยะจาก `design/tokens.json` | Phase 3 |
| `theme.tsx` | ธีมมืด สว่าง หรือตามเครื่อง | Phase 3 |
| `Text.tsx` | ขนาดและน้ำหนักตัวอักษรตาม DESIGN_SYSTEM หัวข้อ 4 | Phase 3 |
| `Icon.tsx` | ไอคอน Lucide ชุดที่ใช้ในแบบ | Phase 3 |
| `Button.tsx` | ปุ่มหลัก ปุ่มรอง ปุ่มลบ และปุ่มข้อความ ต้องส่งการทำงานมาด้วยเสมอ จึงสร้างปุ่มเปล่าไม่ได้ | Phase 3 |
| `Choice.tsx` | ตัวเลือก ชิป และสวิตช์ | Phase 3 |
| `Stepper.tsx` | ปุ่มเพิ่มลดที่หยุดเมื่อถึงขอบ | Phase 3 |
| `Field.tsx` | ช่องกรอกพร้อมข้อผิดพลาดใต้ช่อง | Phase 3 |
| `ValueRow.tsx` | แถวข้อมูลที่ต้องมีค่า หน่วย เวลา และที่มา ขาดข้อใดโค้ดจะไม่ผ่านการตรวจ | Phase 3 |
| `OriginTag.tsx` | ป้ายที่มา 5 แบบ | Phase 3 |
| `CapabilityTag.tsx` | ป้ายสถานะความสามารถ 5 แบบ | Phase 3 |
| `Card.tsx` | การ์ดและหัวข้อ | Phase 3 |
| `Sheet.tsx` | แผ่นเลื่อนขึ้น | Phase 3 |
| `Notice.tsx` | แถบแจ้งในหน้า | Phase 3 |
| `StateView.tsx` | สถานะว่าง กำลังโหลด และผิดพลาด | Phase 3 |
| `TabBar.tsx` | หน้าตาของเมนูล่าง | Phase 3 |
| `BandPicture.tsx` | ภาพวาดสายรัด | Phase 3 |
| `Screen.tsx` | โครงของทุกหน้า: หัวเรื่อง ส่วนที่เลื่อน และปุ่มด้านล่าง | Phase 3 |
| `PageHead.tsx` | หัวของกราฟ: ค่าที่เลือก เวลา และที่มา | Phase 3 |
| `RecordRow.tsx` | แถวหนึ่งระเบียนในรายการย้อนหลัง | Phase 3 |
| `ScoreSheet.tsx` | แผ่นอธิบายว่าคะแนนคิดอย่างไร | Phase 3 |
| `ConsentFacts.tsx` | ห้าเรื่องที่ทุกหน้าขอความยินยอมต้องบอก | Phase 3 |
| `BandParts.tsx` | ขั้นตอนการเชื่อม ปัญหาพร้อมวิธีแก้ และรายการสายรัดที่พบ | Phase 3 |
| `StartupProblem.tsx` | หน้าที่ขึ้นเมื่อเปิดฐานข้อมูลไม่ได้ | Phase 3 |
| `bandStatus.ts` | ข้อความสถานะสายรัดบรรทัดเดียว | Phase 3 |
| `typeLook.ts` | ไอคอน หน้าที่เปิด และแบบฟอร์มของข้อมูลแต่ละชนิด | Phase 3 |
| `forms/GlucoseForm.tsx` | แบบบันทึกน้ำตาล mg/dL หรือ mmol/L | Phase 3 |
| `forms/BodyForm.tsx` | แบบบันทึกน้ำหนักและไขมัน | Phase 3 |
| `forms/BloodPressureForm.tsx` | แบบบันทึกความดันจากเครื่องพันแขน | Phase 3 |
| `forms/WorkoutForm.tsx` | แบบบันทึกการออกกำลังกาย ตรวจเวลาทับกันก่อนบันทึก | Phase 3 |
| `forms/SleepTimesForm.tsx` | แบบกรอกเวลาเข้านอนและตื่น | Phase 3 |
| `forms/QuickEntry.tsx` | เลือกว่าจะบันทึกค่าใดเอง | Phase 3 |
| `forms/EntrySheet.tsx` | แผ่นที่เปิดแบบฟอร์มให้ตรงชนิด ทั้งเพิ่มและแก้ไข | Phase 3 |
| `forms/WhenField.tsx` | วันและเวลาที่วัด | Phase 3 |
| `forms/FormProblem.tsx` | เหตุที่บันทึกไม่ได้ | Phase 3 |
| `forms/GoalsSheet.tsx` | ปรับเป้าหมายต่อวัน | Phase 3 |
| `forms/PersonForm.tsx` | ข้อมูลส่วนตัวที่ใช้คำนวณ | Phase 3 |
| `forms/ExportSheet.tsx` | ส่งออก CSV, PDF หรือไฟล์สำรอง | Phase 3 |
| `forms/RestoreSheet.tsx` | กู้คืนจากไฟล์สำรอง | Phase 3 |
| `forms/EraseSheets.tsx` | ลบบางส่วนและลบทั้งหมด | Phase 3 |
| `forms/TwoFactorSheet.tsx` | เปิดการเข้าสู่ระบบสองขั้น | Phase 3 |

### 6.4 `src/charts/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `ScoreRing.tsx` | วงคะแนน วงเป็นขีดเมื่อไม่มีข้อมูล ไม่ใช่เลข 0 | Phase 3 |
| `TrendChart.tsx` | กราฟเส้นพร้อมช่วงปกติ และเว้นว่างช่วงที่ไม่มีข้อมูล | Phase 3 |
| `BarChart.tsx` | กราฟแท่งรายชั่วโมงถึงรายปี | Phase 3 |
| `SleepChart.tsx` | ระยะการนอนตามเวลา | Phase 3 |
| `CompareRows.tsx` | กราฟเรียงกันหลายแถวแทนการใช้แกนตั้งสองแกน | Phase 4 |
| `EcgTrace.tsx` | วาดคลื่นจากระเบียน ECG จริงเท่านั้น ไม่มีภาพตัวอย่างในไฟล์ | Phase 4 |
| `useScrub.ts` | การลากเพื่ออ่านค่าแต่ละจุด | Phase 3 |
| `ChartTable.tsx` | ตารางให้อ่านแทนกราฟ | Phase 3 |
| `Frame.tsx` | เส้นอ้างอิง ป้ายแกน และการอ่านค่าที่กราฟทุกแบบใช้ร่วมกัน | Phase 3 |
| `paths.ts` | คณิตศาสตร์ของแกนและเส้นกราฟ | Phase 3 |

### 6.5 `src/i18n/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `index.ts` | เลือกภาษาและดึงข้อความ | Phase 3 |
| `th.ts` | ข้อความภาษาไทยทั้งแอป | Phase 3 |
| `en.ts` | ข้อความภาษาอังกฤษ | Phase 3 |
| `format.ts` | วันที่ พ.ศ. หรือ ค.ศ. เวลา ตัวเลข และหน่วยที่แสดง | Phase 3 |
| `describe.ts` | คำอธิบายสั้นของหนึ่งระเบียน | Phase 3 |

## 7. ส่วนอื่น

### 7.1 `src/analytics/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `baseline.ts` | ค่าปกติของผู้ใช้จาก 28 วัน ต้องมีอย่างน้อย 14 คืน | Phase 3 |
| `hrv.ts` | คำนวณ RMSSD จากช่วงห่างการเต้น และไม่รับ SDNN ปนในชุดเดียวกัน | Phase 3 |
| `restingHeartRate.ts` | ค่าเฉลี่ย 30 นาทีที่ต่ำที่สุดระหว่างหลับ | Phase 4 |
| `sleepScore.ts` | คะแนนการนอนจาก 3 ส่วน | Phase 3 |
| `recoveryScore.ts` | คะแนนการฟื้นตัวจาก 4 ส่วน และป้ายเมื่อข้อมูลไม่ครบ | Phase 3 |
| `healthScore.ts` | ค่าเฉลี่ยของการนอน การฟื้นตัว และกิจกรรม ถ้าไม่ครบสามอย่างจะไม่คืนคะแนน | Phase 3 |
| `activityLoad.ts` | เวลาขยับตัวและภาระกิจกรรม เกณฑ์แบ่งระดับจะกำหนดใน Phase 5 | Phase 4 |
| `bodyMetrics.ts` | BMI มวลไขมัน และมวลไร้ไขมันจากค่าที่กรอก | Phase 3 |
| `trends.ts` | ค่าเฉลี่ย ต่ำสุด สูงสุด และการเทียบสองช่วงเวลา ข้ามวันที่ไม่มีข้อมูล | Phase 3 |
| `periods.ts` | แบ่งช่วงวันเป็นวันถึงปี และช่วงก่อนหน้าที่ยาวเท่ากัน | Phase 3 |
| `correlations.ts` | ความสัมพันธ์ 6 คู่ ต้องมีข้อมูลอย่างน้อย 28 วัน | Phase 5 |

### 7.2 `src/alerts/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `rules.ts` | ค่าเริ่มต้นและช่วงที่ปรับได้ของการเตือน 10 แบบ | Phase 6 |
| `evaluate.ts` | เตือนเมื่อข้อมูลผ่านการตรวจ ยังใหม่พอ และเกิดซ้ำตามเกณฑ์ | Phase 6 |
| `quietHours.ts` | ช่วงเวลาเงียบ เก็บในรายการแต่ไม่เด้ง | Phase 6 |
| `notify.ts` | แสดงการแจ้งเตือนจากในมือถือ ข้อความไม่มีค่าสุขภาพ | Phase 6 |

### 7.3 `src/platforms/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `platformAdapter.ts` | คำสั่งที่ทุกแพลตฟอร์มต้องตอบ และสถานะ 5 แบบ | Phase 4 |
| `platformSync.ts` | ลำดับการซิงก์ของทุกแพลตฟอร์ม และบันทึกผลลง `sync_history` | Phase 4 |
| `exportRules.ts` | ตรวจ 3 เงื่อนไขก่อนส่งออก และสร้างรหัส `isoop:{รหัสระเบียน}` พร้อมเวอร์ชัน | Phase 4 |
| `loopGuard.ts` | กันข้อมูลวนกลับทั้ง 4 เส้นทางใน PLATFORM_INTEGRATION หัวข้อ 7 | Phase 4 |
| `appleHealth/permissions.ts` | ขอสิทธิ์อ่านและเขียนแยกกันทีละชนิด | Phase 4 |
| `appleHealth/mapping.ts` | จับคู่ชนิดข้อมูลกับ HealthKit ชนิดที่ Apple ไม่ให้เขียน เช่น ECG ไม่มีทางเขียนในโค้ด | Phase 4 |
| `appleHealth/read.ts` | อ่านเฉพาะส่วนที่เปลี่ยน และใช้ยอดรวมที่ Apple Health คำนวณให้ | Phase 4 |
| `appleHealth/write.ts` | เขียนพร้อมรหัสซิงก์และเวอร์ชัน การส่งซ้ำจึงแทนที่ของเดิม | Phase 4 |
| `healthConnect/permissions.ts` | ขอสิทธิ์ทีละชนิด รวมถึงสิทธิ์ข้อมูลย้อนหลังและสิทธิ์เบื้องหลัง | Phase 4 |
| `healthConnect/mapping.ts` | จับคู่ชนิดข้อมูล HRV รับเฉพาะ RMSSD | Phase 4 |
| `healthConnect/read.ts` | อ่านส่วนที่เปลี่ยน เมื่อ token หมดอายุให้อ่านใหม่ 30 วันแล้วกันซ้ำ | Phase 4 |
| `healthConnect/write.ts` | เขียนด้วย `clientRecordId` และ `clientRecordVersion` | Phase 4 |
| `strava/connect.ts` | เปิดหน้าอนุญาตของ Strava ส่วนรหัสลับและ token อยู่ฝั่งเซิร์ฟเวอร์ | Phase 4 ถ้า Strava อนุมัติ |
| `strava/activityFile.ts` | สร้างไฟล์กิจกรรมจากรายการที่ผู้ใช้เลือก | Phase 4 ถ้า Strava อนุมัติ |
| `strava/upload.ts` | ส่งไฟล์หลังผู้ใช้กดยืนยัน และแสดง "มีกิจกรรมนี้อยู่แล้ว" เมื่อซ้ำ | Phase 4 ถ้า Strava อนุมัติ |
| `strava/recentActivities.ts` | กิจกรรมจาก Strava ดูอย่างเดียวไม่เกิน 7 วัน ไม่เข้าตารางสุขภาพและไม่ส่งให้ AI | Phase 4 ถ้า Strava อนุมัติ |

### 7.4 `src/ai/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `facts.ts` | สรุปสถิติเป็นข้อเท็จจริงพร้อมรหัสอ้างอิง | Phase 5 |
| `allowedData.ts` | ตัดแหล่งที่ห้ามส่งออก เช่น Strava และ Apple Health และตัดข้อมูลระบุตัวตน | Phase 5 |
| `localTools.ts` | ชุดคำสั่งค้นข้อมูลที่ AI เรียกได้ ทำงานในมือถือและอ่านอย่างเดียว | Phase 5 |
| `gateway.ts` | ส่งคำขอไป `ai-gateway` เมื่อมีความยินยอมครบ | Phase 5 |
| `numberCheck.ts` | เทียบตัวเลขทุกตัวในคำตอบกับข้อเท็จจริง ถ้าไม่ตรงใช้ข้อความแม่แบบแทน | Phase 5 |
| `templates.ts` | ข้อความแม่แบบเมื่อปิด AI หรือ AI ตอบไม่ได้ | Phase 5 |
| `emergency.ts` | พบคำที่บอกอาการฉุกเฉินแล้วแสดง "โทร 1669" ทันทีโดยไม่รอ AI | Phase 5 |

### 7.5 `src/reports/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `exportCsv.ts` | ไฟล์ CSV ทุกชนิดข้อมูล พร้อมหน่วย เวลา และที่มา | Phase 3 |
| `exportPdf.ts` | สร้าง PDF ในมือถือ | Phase 3 |
| `backupFile.ts` | ไฟล์สำรองทั้งแอป เข้ารหัสด้วยรหัสของผู้ใช้ และกู้คืนจากไฟล์ | Phase 3 |
| `exportDiagnostics.ts` | ไฟล์ผลตรวจสายรัดเป็น JSON ปิดบัง MAC | Phase 3 |
| `share.ts` | เปิดหน้าแชร์ของมือถือ แล้วลบไฟล์ชั่วคราว | Phase 3 |
| `buildReport.ts` | ตัวเลขของรายงานรายวัน สัปดาห์ เดือน และปี | Phase 5 |
| `reportPage.ts` | หน้ากระดาษของรายงาน | Phase 5 |
| `schedule.ts` | สร้างรายงานอัตโนมัติตามที่ผู้ใช้ตั้ง | Phase 5 |

### 7.6 `src/privacy/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `consents.ts` | บันทึก ถอน และตอบว่าอนุญาตหรือไม่ ของความยินยอม 6 ข้อ | Phase 3 |
| `consentTexts.ts` | ข้อความ 5 เรื่องของแต่ละข้อพร้อมเลขเวอร์ชัน | Phase 3 |
| `appLock.ts` | ล็อกแอป วิธีที่ใช้อยู่ใน `lockMethod.ts` ค่าที่เปิดไว้เก็บในเครื่องนั้น ไม่ซิงก์ | Phase 3 |
| `privacyCover.tsx` | บังหน้าจอเมื่อสลับแอป | Phase 3 |
| `safeLog.ts` | ทางเดียวที่เขียน log ได้ ตัดค่าสุขภาพ MAC และ token ออก | Phase 3 |
| `deleteData.ts` | ลบตามชนิดหรือช่วงเวลา ทั้งในมือถือและบนคลาวด์ | Phase 3 |
| `retention.ts` | ลบข้อมูลครบอายุ: ผลดิบ 90 วัน บันทึกการเชื่อมต่อ 30 วัน แคช Strava 7 วัน | Phase 3 |

### 7.7 `src/cloud/` และ `src/background/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `client.ts` | ตัวเชื่อม Supabase ใช้กุญแจสาธารณะเท่านั้น และเก็บ session ในฐานข้อมูลที่เข้ารหัส | Phase 3 |
| `session.ts` | สมัคร เข้าสู่ระบบด้วยอีเมล Apple หรือ Google ลืมรหัสผ่าน และออกจากระบบ | Phase 3 |
| `twoFactor.ts` | เปิดใช้และตรวจรหัส 6 หลักจากแอปยืนยันตัวตน | Phase 3 |
| `cloudSync.ts` | ส่งและรับระเบียนกับคลาวด์ผ่านคิว `sync_queue` | Phase 3 |
| `deleteAccount.ts` | เรียก `account-delete` แล้วลบฐานข้อมูลในมือถือ | Phase 3 |
| `rows.ts` | แปลงระเบียนเป็นแถวของคลาวด์และกลับ | Phase 3 |
| `problems.ts` | แปลงข้อผิดพลาดของคลาวด์เป็นรหัสที่หน้าจออธิบายได้ | Phase 3 |

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `tasks.ts` | งานที่ระบบปลุกเป็นระยะ: อ่านแพลตฟอร์ม และลบข้อมูลครบอายุ | Phase 4 |

### 7.8 ไฟล์ชั้นนอกสุด

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `app.config.ts` | ชื่อแอป ข้อความขอสิทธิ์ และเปิด SQLCipher โหมดเบื้องหลัง `bluetooth-central` เพิ่มใน Phase 4 | Phase 3 |
| `package.json` | เวอร์ชันแพ็กเกจและคำสั่งที่ใช้ | Phase 3 |
| `tsconfig.json` | ตั้งให้ `@/` หมายถึง `src/` | Phase 3 |
| `eslint.config.js` | บังคับกฎหัวข้อ 3 โดยห้ามเรียกไฟล์ข้ามชั้น | Phase 3 |
| `jest.config.js` | ค่าตั้งของการทดสอบ | Phase 3 |
| `plugins/withoutBackup.js` | กันข้อมูลแอปออกจากการสำรองของ Android | Phase 3 |
| `plugins/withoutAppleSignIn.js` | เอาสิทธิ์ Sign in with Apple ออกเมื่อยังไม่เปิดใช้ เพื่อให้ Apple ID แบบฟรีเซ็นแอปได้ | Phase 3 |
| `.github/workflows/ios.yml` | ให้ GitHub สร้าง `isoop.ipa` ที่ยังไม่เซ็น และลองเปิดแอปในเครื่องจำลอง | Phase 3 |
| `modules/private-storage/` | กันฐานข้อมูลออกจากการสำรองของ iCloud เขียนด้วย Swift | Phase 3 |
| `.gitignore` | กันไฟล์ SDK กุญแจ และโฟลเดอร์ที่สร้างอัตโนมัติไม่ให้เข้าที่เก็บโค้ด | Phase 3 |
| `.env.example` | ชื่อค่าสาธารณะที่ต้องตั้ง ไม่มีกุญแจลับ | Phase 3 |
| `README.md` | วิธีติดตั้ง รัน และทดสอบ | Phase 3 |
| `assets/` | ไอคอนแอปและภาพเปิดแอป | Phase 3 |

### 7.9 `supabase/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `config.jsonc` | ค่าตั้งสำหรับรันในเครื่องนักพัฒนา | Phase 3 |
| `migrations/<เวลา>_users_devices.sql` | SQL 1 ใน DATABASE_SCHEMA | Phase 3 |
| `migrations/<เวลา>_health_records.sql` | SQL 2 | Phase 3 |
| `migrations/<เวลา>_platforms_ai_privacy.sql` | SQL 3 | Phase 3 |
| `migrations/<เวลา>_access_rules.sql` | SQL 4 และฟังก์ชันกันซ้ำ | Phase 3 |
| `migrations/<เวลา>_purge_strava_cache.sql` | งานลบแคช Strava ตามเวลา | Phase 4 ถ้า Strava อนุมัติ |
| `tests/rules.test.sql` | กฎฐานข้อมูล 45 ข้อ รวมถึงทุกตารางเปิด Row Level Security | Phase 3 |
| `functions/_shared/requireUser.ts` | ตรวจว่าใครเรียก และผ่านการยืนยันสองขั้นแล้วถ้าบัญชีเปิดไว้ | Phase 3 |
| `functions/_shared/requireConsent.ts` | ตรวจความยินยอมซ้ำก่อนส่งให้ Strava หรือ AI ส่วนการสำรองข้อมูลตรวจในฟังก์ชัน `save_records` ของฐานข้อมูลแล้ว | Phase 4 |
| `functions/_shared/audit.ts` | บันทึก `audit_logs` และ log ที่ไม่มีค่าสุขภาพ | Phase 3 |
| `functions/account-delete/index.ts` | ลบทุกแถวของผู้ใช้ และยกเลิก token ของ Strava ก่อนลบเมื่อ Phase 4 มีการเชื่อม Strava | Phase 3 |
| `functions/strava-oauth/index.ts` | แลก ต่ออายุ และยกเลิก token เก็บใน `private.oauth_tokens` | Phase 4 ถ้า Strava อนุมัติ |
| `functions/strava-upload/index.ts` | อัปโหลดกิจกรรมและตรวจผลจนเสร็จ | Phase 4 ถ้า Strava อนุมัติ |
| `functions/ai-gateway/index.ts` | จำกัดจำนวนครั้ง ส่งให้ผู้ให้บริการ AI และไม่เก็บค่าสุขภาพ | Phase 5 |

แต่ละฟังก์ชันมีไฟล์ `deno.json` ของตัวเองตาม[คำแนะนำของ Supabase](https://supabase.com/docs/guides/functions/dependencies) ตาราง `private.oauth_tokens` และ `private.audit_logs` เข้าถึงได้จากฟังก์ชันเหล่านี้เท่านั้น

### 7.10 ไฟล์ของ PWA

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `index.js` | จุดเริ่มของแอป เรียก `src/openingLink.ts` ก่อนเปิดหน้าแรก | Phase 3 |
| `src/openingLink.web.ts` | โหลดหน้าประวัติใหม่แล้วแท็บยังตรง | Phase 3 |
| `public/index.html` | หน้าเว็บเปล่าที่แอปเปิดขึ้นมา และข้อความเมื่อปิด JavaScript | Phase 3 |
| `public/manifest.webmanifest, public/icons/` | ชื่อ ไอคอน และสีเมื่อติดตั้งลงหน้าจอโฮม | Phase 3 |
| `src/db/storage.web.ts, src/db/web/worker.ts, protocol.ts` | รันฐานข้อมูลใน worker และกันเปิดซ้อนหลายหน้าต่าง | Phase 3 |
| `src/db/web/files.ts, importMeta.ts` | ที่เก็บไฟล์ของ SQLite ใน OPFS และไฟล์สำรองในหน่วยความจำ | Phase 3 |
| `src/db/web/vault.ts, src/db/secrets.web.ts` | เก็บความลับแบบเข้ารหัสด้วยกุญแจของเบราว์เซอร์ | Phase 3 |
| `src/db/key.web.ts` | กุญแจของฐานข้อมูล และการห่อด้วยรหัสล็อก | Phase 3 |
| `src/privacy/lockMethod.ts, lockMethod.web.ts` | Face ID ในแอป native และรหัสของแอปใน PWA | Phase 3 |
| `src/ui/PasscodeGate.tsx, src/ui/forms/PasscodeSheets.tsx` | ใส่รหัส ตั้งรหัส และลืมรหัส | Phase 3 |
| `src/queries/useWebApp.web.ts, webAppState.ts` | ติดตั้ง ออฟไลน์ รุ่นใหม่ ลิงก์ที่กดขณะแอปเปิดอยู่ และแชร์ลิงก์แอป | Phase 3 |
| `src/ui/WebNotices.tsx, src/ui/forms/InstallSheet.tsx` | แถบแจ้งรุ่นใหม่และไฟล์พร้อม และหน้าวิธีติดตั้ง | Phase 3 |
| `src/charts/draw.web.tsx` | วาดกราฟด้วย SVG แทน Skia | Phase 3 |
| `src/reports/share.web.ts, backupStore.web.ts, pdfFile.web.ts` | หน้าแชร์ ดาวน์โหลด และหน้าพิมพ์ | Phase 3 |
| `src/cloud/browserLogin.web.ts` | กลับจากลิงก์ในอีเมลและการเข้าสู่ระบบ | Phase 3 |
| `src/i18n/platform.web.ts, platform.ios.ts` | ข้อความที่ต่างไปในเบราว์เซอร์ และบน iPhone | Phase 3 |
| `src/ui/system.web.ts` | สีของแถบเบราว์เซอร์ ภาษาของหน้า ลิงก์ออก และกันจอดับระหว่างวัดสด | Phase 3 |
| `src/ui/links.ts` | ที่อยู่ของแอปและเว็บอื่นทั้งหมดที่แอปพาไป | Phase 3 |
| `src/ui/LiveHeart.tsx, NoBluetooth.tsx` | การ์ดชีพจรสด และทางไปต่อเมื่อเบราว์เซอร์ไม่มีบลูทูธ | Phase 3 |
| `src/ui/forms/LinksSheet.tsx` | แชร์แอปและคัดลอกลิงก์ที่เปิดตรงหน้า | Phase 3 |
| `modules/majdomo-loop-ble/src/MajdomoLoopBleModule.web.ts` | เชื่อมและตรวจสอบด้วย Web Bluetooth | Phase 3 |
| `modules/majdomo-loop-ble/src/heartRateChannel.web.ts` | จุดเดียวที่ขอรับค่าต่อเนื่อง ได้เฉพาะ `180D/2A37` | Phase 3 |

### 7.11 ชื่อเดิมที่คงไว้

แอปเคยชื่อ LOOP HEALTH ชื่อที่ผู้ใช้เห็นเปลี่ยนเป็น isoop ทั้งหมดแล้ว ส่วนชื่อภายในต่อไปนี้คงเดิม เพราะถ้าเปลี่ยน แอปที่ติดตั้งไว้จะหาข้อมูลเดิมไม่พบ

| ชื่อ | อยู่ใน |
|---|---|
| ที่เก็บฐานข้อมูล กุญแจ และรหัสของสายรัด ขึ้นต้นด้วย `loop-health` | `src/db/`, `src/devices/deviceManager.ts` |
| `"id": "loop-health"` | `public/manifest.webmanifest` |
| แหล่งข้อมูล `loop_health` ของค่าที่แอปคำนวณ | ฐานข้อมูลและ `supabase/` ในไฟล์ CSV แสดงเป็น `isoop` |

ไฟล์สำรองใหม่ลงท้ายด้วย `.isoop` และแอปยังเปิดไฟล์ `.lhb` เดิมได้

## 8. การตรวจและการทดสอบ

### 8.1 `scripts/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `check-all.mjs` | รันทุกข้อก่อนรวมโค้ด | Phase 3 |
| `check-secrets.mjs` | หากุญแจลับและรหัสผ่านในโค้ด | Phase 3 |
| `check-http.mjs` | หาที่อยู่ `http://` ในโค้ดของแอป | Phase 3 |
| `check-release.mjs` | สร้างชุดเผยแพร่แล้วตรวจว่าไม่มี `MockAdapter` | Phase 3 |
| `check-logs.mjs` | หาการเขียน log ที่ไม่ผ่าน `safeLog.ts` | Phase 3 |
| `check-read-only.mjs` | หาคำสั่งเขียน และการสมัครรับข้อมูลนอกช่องชีพจรมาตรฐาน | Phase 3 |
| `_files.mjs` | ตัวช่วยที่สคริปต์ตรวจใช้ร่วมกัน | Phase 3 |
| `check-sdk-commands.mjs` | หาคำสั่ง SDK ที่เรียกนอก `AllowedCommands` และคำสั่งต้องห้าม | Phase 3 หลังผ่านด่าน 1 |
| `_cloud.mjs` | ที่อยู่ Supabase และกุญแจสาธารณะ ใช้เมื่อไม่ได้ตั้งค่าเอง | Phase 3 |
| `build-web.mjs` | สร้าง PWA ใน `dist/` พร้อม service worker กฎความปลอดภัย และไฟล์ตั้งค่าของโฮสต์ | Phase 3 |
| `service-worker.js` | เก็บไฟล์ของแอปไว้ใช้ออฟไลน์ ไม่เก็บข้อมูลสุขภาพ | Phase 3 |
| `serve-web.mjs` | เปิด `dist/` ในเครื่องนักพัฒนา | Phase 3 |
| `test-web.mjs` | สร้าง PWA แล้วรัน `tests/web/` ใน Chromium | Phase 3 |
| `check-web-types.mjs` | ตรวจว่าไฟล์ `.web.ts` ใช้แทนไฟล์หลักได้ครบ | Phase 3 |
| `check-contrast.mjs` | ความคมชัดของทุกคู่สีใน `design/tokens.json` | Phase 3 |

การตรวจอัตโนมัติ 6 ข้อใน SECURITY_POLICY หัวข้อ 10 อยู่ในตารางนี้ 5 ข้อ ส่วน Row Level Security อยู่ใน `rules.test.sql`

### 8.2 `tests/`

| ไฟล์ | หน้าที่ | เริ่มเมื่อ |
|---|---|---|
| `engine/validate.test.ts` | ค่าว่าง ค่าเกินช่วง และเวลาที่เป็นไปไม่ได้ | Phase 3 |
| `engine/normalize.test.ts` | หน่วยและเขตเวลา รวมถึงการเปลี่ยนเขตเวลาระหว่างวัน | Phase 3 |
| `engine/dedupe.test.ts` | อ่านซ้ำแล้วจำนวนไม่เพิ่ม และของเก่าทับของใหม่ไม่ได้ | Phase 3 |
| `engine/sourcePriority.test.ts` | ก้าวจากสองแหล่งไม่ถูกบวกกัน | Phase 3 |
| `analytics/scores.test.ts` | ได้ 85, 66 และ 74 ตามตัวอย่างใน SYSTEM_ARCHITECTURE หัวข้อ 7 | Phase 3 |
| `analytics/hrv.test.ts` | SDNN กับ RMSSD ไม่ปนกัน | Phase 3 |
| `db/open.test.ts` | ไม่ยอมเปิดเมื่อไม่มีการเข้ารหัส | Phase 3 |
| `devices/connectionState.test.ts` | ไม่มีทางขึ้น "เชื่อมต่อแล้ว" ก่อนถึง Ready | Phase 3 |
| `devices/heartRate.test.ts` | ถอดค่าชีพจร ไม่ค้างค่าเก่า บันทึกนาทีละหนึ่งค่า และไม่เกิดเครื่องซ้ำ | Phase 3 |
| `privacy/consents.test.ts` | ปิดความยินยอมแล้วไม่มีข้อมูลออกทางใด | Phase 3 |
| `analytics/periods.test.ts` | ขอบของเดือน ไตรมาส และปี และช่วงที่ไม่มีข้อมูลไม่เป็น 0 | Phase 3 |
| `charts/scale.test.ts` | แกนกราฟครอบทุกค่าและเส้นห่างเท่ากัน | Phase 3 |
| `db/schema.test.ts` | ตารางในมือถือตรงกับบนคลาวด์ | Phase 3 |
| `i18n/strings.test.ts` | ข้อความไทยและอังกฤษครบและใช้ตัวแปรชุดเดียวกัน | Phase 3 |
| `privacy/appLock.test.ts` | ล็อกแอปและเวลาที่ต้องปลดล็อกใหม่ | Phase 3 |
| `privacy/deleting.test.ts` | ลบ เลิกทำ และลบข้อมูลครบอายุ | Phase 3 |
| `queries/manualEntry.test.ts` | แก้ค่าเดิมแล้วไม่เกิดรายการซ้ำ | Phase 3 |
| `reports/exports.test.ts` | CSV, PDF และไฟล์สำรองที่กู้คืนได้ครบ | Phase 3 |
| `cloud/live.test.ts` | บัญชี การซิงก์สองเครื่อง และลบบัญชี กับ Supabase ที่รันในเครื่อง | Phase 3 |
| `screens/buttons.test.tsx` และ `buttonsHealth`, `buttonsHistory`, `buttonsMore` | เปิดทุกหน้าของ Phase 3 แล้วกดทุกปุ่ม ปุ่มที่ไม่ทำอะไรหรือไม่มีชื่อให้โปรแกรมอ่านหน้าจอถือว่าไม่ผ่าน | Phase 3 |
| `screens/flows.test.tsx` | เปิดครั้งแรก กรอกแล้วเห็นค่า ล็อกแอป และสายรัดหลุด | Phase 3 |
| `web/storage.mjs`, `lock.mjs`, `files.mjs`, `install.mjs`, `bluetooth.mjs`, `pages.mjs`, `subfolder.mjs`, `cloud.mjs` | เปิด PWA ใน Chromium จริง: ข้อมูลและการเข้ารหัส รหัสล็อก ไฟล์ ออฟไลน์และรุ่นใหม่ บลูทูธจำลอง ทุกปุ่มของทุกหน้า โฮสต์ในโฟลเดอร์ย่อย และบัญชี | Phase 3 |
| `support/` | ตัวแทนความสามารถของมือถือระหว่างทดสอบ | Phase 3 |
| `device-reports/TEMPLATE.md` | แบบบันทึกผลทดสอบกับ LOOP จริง 12 ข้อ ไม่มีค่าสุขภาพหรือ MAC | Phase 3 |
| `devices/veepooMapping.test.ts` | ตัวแปลงข้อมูล เทียบกับผลจริงจากสายรัดของคุณ | Phase 4 หลังผ่านด่าน 1–3 |
| `platforms/exportRules.test.ts` | ส่งออกเฉพาะที่ผ่าน 3 เงื่อนไข | Phase 4 |
| `platforms/loopGuard.test.ts` | ข้อมูลไม่วนกลับทั้ง 4 เส้นทาง | Phase 4 |
| `ai/numberCheck.test.ts` | จับตัวเลขที่ไม่ตรงได้ | Phase 5 |
| `ai/questions.json` | ชุดคำถามอย่างน้อย 50 ข้อที่รู้คำตอบ | Phase 5 |
| `alerts/evaluate.test.ts` | ค่าผิดพลาด ค่าเก่า และช่วงเวลาเงียบไม่ทำให้เตือน | Phase 6 |

ไฟล์ทดสอบอยู่นอก `src/app/` เพราะ Expo [ให้มีเฉพาะหน้าจอในโฟลเดอร์นั้น](https://docs.expo.dev/router/reference/testing/)

## 9. แพ็กเกจที่ใช้

| ส่วน | แพ็กเกจและเวอร์ชัน | ใช้ที่ |
|---|---|---|
| โครงแอป | `expo` 58.1.5, `react-native` 0.88.2, `expo-router` 58.1.2, `expo-dev-client` 58.0.23 | ทั้งแอป |
| ฐานข้อมูลและกุญแจ | `expo-sqlite` 58.0.20, `expo-secure-store` 58.0.4, `expo-crypto` 58.0.9, `@noble/hashes` 2.5.1 | `src/db/`, `src/reports/` |
| ล็อกแอปและบังหน้าจอ | `expo-local-authentication` 58.0.3, `expo-screen-capture` 58.0.6 | `src/privacy/` |
| กราฟและการลาก | `@shopify/react-native-skia` 2.14.0, `react-native-reanimated` 4.7.1, `react-native-worklets` 0.13.3, `react-native-gesture-handler` 3.3.0 | `src/charts/`, `src/ui/` |
| ไอคอนและตัวอักษร | `lucide-react-native` 1.96.0, `react-native-svg` 15.16.0, `expo-font` 58.0.12, `@expo-google-fonts/ibm-plex-sans-thai` 0.4.1 และชุด Condensed | `src/ui/` |
| PWA | `react-native-web` 0.21.4, `react-dom` 19.3.0, `@journeyapps/wa-sqlite` 2.0.11 | ไฟล์ `.web.ts` |
| แพลตฟอร์มสุขภาพ | `@kingstinct/react-native-healthkit` 16.2.0, `react-native-health-connect` 5.2.0 | `src/platforms/` |
| บัญชีและคลาวด์ | `@supabase/supabase-js` 2.121.0, `expo-apple-authentication` 58.0.3, `expo-web-browser` 58.1.0 | `src/cloud/`, `src/platforms/strava/` |
| ไฟล์ | `expo-print` 58.0.9, `expo-sharing` 58.0.25, `expo-file-system` 58.0.18, `expo-document-picker` 58.0.5 | `src/reports/` |
| แจ้งเตือนและงานเบื้องหลัง | `expo-notifications` 58.1.12, `expo-background-task` 58.0.16, `expo-task-manager` 58.0.17 | `src/alerts/`, `src/background/` |
| ทดสอบ | `jest-expo` 58.0.18, `@testing-library/react-native` 14.1.1, `eslint-config-expo` 58.0.4, `better-sqlite3-multiple-ciphers` 13.2.0 | `tests/` |

เวอร์ชันส่วนใหญ่มาจาก[รายการที่ Expo 58 ระบุให้ใช้คู่กัน](https://github.com/expo/expo/blob/sdk-58/packages/expo/bundledNativeModules.json) ที่เหลือตรวจจาก npm เมื่อ 26 ธันวาคม 2026 และล็อกไว้ใน `package-lock.json` แพ็กเกจของ Phase 4 ขึ้นไปยังไม่ได้ติดตั้ง

## 10. ผลของเรื่องที่ต้องตัดสินใน Phase 3

| เรื่อง | ผล |
|---|---|
| รุ่นของ Expo Modules API | ใช้รุ่นเดิม เพราะชุดคำสั่งครบสำหรับโหมดตรวจสอบ ถ้า SDK ของ Veepoo ต้องใช้รุ่น 2.0 จะเปลี่ยนเฉพาะ `MajdomoLoopBleModule` |
| หน้าจอที่ใช้ร่วมหลายแท็บ | ใช้ได้ ยกเว้นหน้าแรกของแท็บ จึงแยกไฟล์หน้าหลักและหน้าสุขภาพ (หัวข้อ 6.1) |
| กุญแจของไฟล์สำรอง | ไม่เพิ่มไลบรารี ใช้ SQLCipher ที่มีอยู่แล้ว ไฟล์ `.lhb` คือฐานข้อมูลที่เข้ารหัสด้วยรหัสของผู้ใช้ (PBKDF2-HMAC-SHA512 256,000 รอบ) |
| วิธี build ฝั่ง iOS | ใช้เครื่อง Mac ของ GitHub สร้างไฟล์ที่ยังไม่เซ็น เจ้าของเครื่องเซ็นเองตอนติดตั้ง จึงไม่ต้องเก็บกุญแจของใครไว้ในที่เก็บโค้ด |
| SDK ต่อกลับเองเมื่อ iOS ปิดแอปได้หรือไม่ | ยัง UNKNOWN ต้องทดสอบกับ iPhone และ LOOP จริงใน Phase 4 |
