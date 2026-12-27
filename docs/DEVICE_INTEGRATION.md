# DEVICE_INTEGRATION — การเชื่อมต่อ MAJDOMO LOOP

สถานะ: เชื่อม ตรวจสอบ และวัดชีพจรสดผ่านช่องมาตรฐานได้ในเว็บแอปและแอป iPhone · 27 ธันวาคม 2026 · **ยังไม่ได้ทดสอบกับเครื่องจริง**

## 1. สรุป

- ทางหลักคือ SDK ทางการของ Veepoo ซึ่งเป็นผู้พัฒนาแพลตฟอร์มเบื้องหลัง G Band ไม่ต้องถอดรหัสโปรโตคอลเอง
- จุดตรวจแรกคือรหัสผู้ผลิต `0xF8F8` ในสัญญาณที่สายรัดส่งออกมา
- ส่วนแปลงข้อมูล (parser) จะยังไม่เริ่มเขียนจนกว่าจะผ่านด่าน 1–3 ในหัวข้อ 4

### 1.1 ใช้บลูทูธกับ LOOP ได้แค่ไหน

| อุปกรณ์ | ตรวจด่าน 1 และดูแบตเตอรี่ | ชีพจรสด | การนอน ก้าว และค่าย้อนหลัง |
|---|---|---|---|
| Chrome หรือ Edge บน Android และคอมพิวเตอร์ | ได้ | ได้**ถ้า LOOP มีช่องมาตรฐาน** `180D/2A37` ซึ่งยัง UNKNOWN | ยังไม่ได้ รอด่าน 1–3 และยังไม่รู้ว่าทำผ่านเว็บได้หรือไม่ |
| iPhone และ iPad (Safari และแอปบนหน้าจอโฮม) | ไม่ได้ Safari [ไม่มี Web Bluetooth](https://caniuse.com/web-bluetooth) ใช้แอป iPhone แถวถัดไปแทน | ไม่ได้ | ไม่ได้ |
| **แอป isoop บน iPhone** ติดตั้งเองตาม [IPHONE_INSTALL](IPHONE_INSTALL.md) | ได้ | ได้**ถ้า LOOP มีช่องมาตรฐาน** `180D/2A37` ซึ่งยัง UNKNOWN | ยังไม่ได้ รอด่าน 1–3 |
| iPhone ผ่านเบราว์เซอร์ [Bluefy](https://apps.apple.com/app/id1492822055) | **UNKNOWN** ยังไม่ได้ทดลอง | **UNKNOWN** | ไม่ได้ |

- เบราว์เซอร์ให้ผู้ใช้เลือกเครื่องจากหน้าต่างของระบบเอง แอปค้นหาหรือเชื่อมเองเบื้องหลังไม่ได้
- หน้าต่างนี้และหน้าค้นหาในแอป iPhone แสดงทุกเครื่องที่บอกชื่อ ไม่กรองด้วย `0xF8F8` เพราะยังไม่ยืนยันว่า LOOP ส่งรหัสนี้ แอปตรวจว่าเป็นตระกูลเดียวกันจากรายการ service หลังเชื่อมต่อ
- แอป iPhone แสดงสายรัดที่แอปอื่นบนเครื่องเดียวกัน เช่น G Band ต่ออยู่ด้วย เพราะสายรัดที่ต่ออยู่มักหยุดประกาศ โดยถามจาก iOS ด้วยรหัส service ในหัวข้อ 2
- หลังปิดแอป เบราว์เซอร์ส่วนใหญ่ลืมเครื่องที่เคยอนุญาต ([Chrome มีการจำเครื่องเป็นตัวเลือกทดลอง](https://googlechrome.github.io/samples/web-bluetooth/get-devices-async-await.html)) แตะ "เชื่อมต่อใหม่" แล้วเลือกเครื่องเดิมอีกครั้ง แอปเทียบด้วยชื่อที่สายรัดประกาศเพื่อไม่ให้เกิดเครื่องซ้ำ
- เบราว์เซอร์ให้อ่านเฉพาะ service ที่ขอไว้ล่วงหน้า แอปขอตามจุดตรวจในหัวข้อ 2 รายการที่เห็นจึงอาจน้อยกว่า nRF Connect
- แอปไม่เปลี่ยนการตั้งค่าของสายรัดและไม่อ่านหมายเลขเครื่อง ทดสอบกับตัวจำลองเท่านั้น **ยังไม่เคยลองกับ LOOP**

### 1.2 ชีพจรสดจากช่องมาตรฐาน

ใช้ Heart Rate Measurement (`2A37`) ใน Heart Rate Service (`180D`) ซึ่งเป็นรูปแบบกลางของ Bluetooth SIG ไม่ใช่โปรโตคอลของผู้ผลิต จึงไม่ต้องรอด่าน 1–3 วิธีถอดค่าเทียบกับ[ตัวอย่างของกลุ่ม Web Bluetooth](https://github.com/WebBluetoothCG/demos/blob/gh-pages/heart-rate-sensor/heartRateSensor.js)

- **ปุ่มวัดขึ้นเฉพาะเมื่ออ่านรายการช่องแล้วพบ `2A37` ที่ส่งค่าต่อเนื่องได้** ถ้าไม่พบ แอปบอกว่าอ่านไม่ได้และพาไป G Band
- **ไม่มีตัวเลขจนกว่าสายรัดจะส่งมา** ไม่มีค่าใหม่เกิน 10 วินาที เซนเซอร์ไม่แนบผิว หรือสายรัดส่ง 0 แอปเอาตัวเลขออก
- **บันทึกนาทีละหนึ่งค่า** เป็นค่าที่วัดได้จริง ไม่เฉลี่ยและไม่เติมนาทีที่ขาด ใช้ `origin = device` และ `connection_method = ble_gatt`
- บันทึกเฉพาะเครื่องที่มีหลักฐานว่าเป็นตระกูลเดียวกับ LOOP เครื่องอื่นดูค่าได้แต่ไม่เก็บ
- ช่วงห่างการเต้น (RR) ที่อาจแถมมาในช่องนี้ยังไม่ใช้ จึงไม่มี HRV จากทางนี้
- เมื่อได้ค่าแรก ชนิดชีพจรเปลี่ยนเป็น PARTIALLY_SUPPORTED ไม่ใช่ CONFIRMED เพราะยังไม่ได้เทียบกับ G Band
- การขอรับค่าคือการเขียนสวิตช์ "ส่งค่า" ของช่องนี้บนสายรัด เป็นสิ่งเดียวที่แอปเขียน เกิดเมื่อผู้ใช้กดวัดเท่านั้น

คำย่อ: **BLE** คือบลูทูธพลังงานต่ำ · **GATT** คือรายการช่องข้อมูลที่อุปกรณ์เปิดให้ แบ่งเป็น service และ characteristic · **SDK** คือชุดเครื่องมือสำเร็จรูปจากผู้ผลิต

## 2. จุดตรวจที่ใช้เทียบ

ทุกค่าคัดจากเอกสารและโค้ดตัวอย่างสาธารณะของผู้ผลิต ไม่มีค่าใดเดาขึ้นเอง

| จุดตรวจ | ค่าที่ผู้ผลิตใช้ | ถ้าพบบน LOOP หมายความว่า |
|---|---|---|
| รหัสผู้ผลิตในสัญญาณโฆษณา | [`0xF8F8`](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/QUICKSTART.md?plain=1#L10) ตามด้วย MAC 6 ไบต์[แบบกลับลำดับ](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/libs/jieli_sdk/utils/util.ts#L74-L75) | เป็นสายรัดตระกูล Veepoo |
| Service ในโค้ดตัวอย่าง WeChat | [`F0080001-0451-4000-B000-000000000000`](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/code/demo/WeiXinSDKTSDemo/miniprogram/pages/index/index.ts#L325) | ตรงกับช่องสื่อสารที่ SDK ใช้ |
| Service ในโค้ดตัวอย่าง iOS | [`F0020001-0451-4000-B000-000000000000`](https://github.com/HBandSDK/iOS_Ble_SDK/blob/c72c5dcb689341967c04cee334d80b969c0eb679/iOS_sdk_source/Demo/VeepooBleSDKDemo/VeepooBleSDKDemo/VeepooSDKViewControllers/VPCustomScanManage.swift#L105) | ตรงกับช่องสื่อสารที่ SDK ใช้ |
| Service ที่ใช้กรองตอนสแกน | [`FEE7`, `FFFF`, `0001`, `180D`](https://github.com/HBandSDK/iOS_Ble_SDK/blob/c72c5dcb689341967c04cee334d80b969c0eb679/iOS_sdk_source/Demo/VeepooBleSDKDemo/VeepooBleSDKDemo/VeepooSDKViewControllers/VPCustomScanManage.swift#L25-L32) | สอดคล้องกับตัวอย่าง แต่ยังไม่พอสรุป |
| Service ของชิป JieLi | [`AE00` (เขียน `AE01`, รับ `AE02`)](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/libs/jieli_sdk/lib/rcsp-impl/bluetooth.ts#L4-L6) | เครื่องใช้ชิป JieLi |

หน้าที่ของ characteristic แต่ละตัวใต้ `F008…` และ `F002…` ยังเป็น **UNKNOWN** จนกว่าจะอ่านจากเครื่อง

ให้มองหาบริการมาตรฐานกลางของ Bluetooth SIG ด้วย เพราะอ่านได้โดยไม่ต้องใช้ SDK: `180D` ชีพจรสด, `180F` แบตเตอรี่, `180A` ข้อมูลรุ่นและเฟิร์มแวร์

## 3. วิธีตรวจเครื่องจริง

ทำได้สองทาง: ใช้หน้า "ตรวจสอบอุปกรณ์" ใน isoop เมื่อติดตั้งแอปบนมือถือได้แล้ว ซึ่งสแกน อ่านรายการ และส่งออกผลเป็นไฟล์ที่ปิดบัง MAC ให้เอง หรือทำตอนนี้เลยด้วย nRF Connect ตามขั้นตอนด้านล่าง ควรทำทาง nRF Connect อย่างน้อยหนึ่งครั้งเพื่อเทียบว่าแอปของเราอ่านถูก (ข้อ 3 ในหัวข้อ 9)

ใช้แอปฟรี **nRF Connect** (Nordic Semiconductor) มีทั้ง iOS และ Android ชื่อปุ่มอาจต่างเล็กน้อยตามเวอร์ชัน

**ข้อควรระวัง**
- ซิงก์ G Band ให้เสร็จก่อน เพราะสายรัดเก็บข้อมูลไว้เพียงไม่กี่วัน
- อย่ากดปุ่ม Write, DFU, OTA, Upgrade หรือ Reset
- ไม่ต้องลบอุปกรณ์ออกจาก G Band

**ขั้น A — ดูข้อมูลใน G Band**
1. เปิดหน้าอุปกรณ์ ถ่ายภาพชื่อ รุ่น และเวอร์ชันเฟิร์มแวร์
2. ถ้าเวอร์ชันมีรูปแบบ `00.77.02.05-5097` ตัวเลขหลังขีดคือ[เลขอุปกรณ์](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L3696) (device number) ซึ่งใช้ตรวจสิทธิ์ฟังก์ชันกับ Veepoo ถ้าไม่มีให้จดว่า "ไม่พบ"

**ขั้น B — สแกน**
1. ปิดแอป G Band และปิดสิทธิ์บลูทูธของ G Band ชั่วคราว (iPhone: การตั้งค่า แล้วเลือก G Band · Android: สิทธิ์ "อุปกรณ์ใกล้เคียง") สายรัดที่ต่ออยู่กับแอปหนึ่งอาจไม่ขึ้นในอีกแอป
2. เปิด nRF Connect กด Scan วาง LOOP ชิดมือถือ แล้วเลือกเครื่องที่สัญญาณแรงที่สุด
3. กางรายละเอียดแล้วถ่ายภาพชื่อ, Manufacturer data (อาจแสดงเป็น `Company <0xF8F8>` หรือ `F8F8…`) และรายการ Service UUID
4. ปิดบัง 6 ไบต์หลัง `F8F8` ได้ เพราะเป็น MAC ของเครื่องคุณ แต่ให้เห็น `F8F8`

**ขั้น C — อ่านรายการ GATT**
1. กด Connect รอจนรายการ service ขึ้นครบ
2. ถ่ายภาพทุก service และ characteristic พร้อมคุณสมบัติ (Read, Write, Notify, Indicate)
3. ถ้ามี `180A` หรือ `180F` ให้กดอ่านค่ารุ่น เฟิร์มแวร์ และแบตเตอรี่
4. กด Disconnect ปิด nRF Connect แล้วเปิดสิทธิ์บลูทูธให้ G Band ตามเดิม

**แบบบันทึกผล**

| รายการ | ผลที่พบ |
|---|---|
| รุ่นมือถือและเวอร์ชันระบบ | |
| ชื่อที่ LOOP แสดงตอนสแกน | |
| Manufacturer data ขึ้นต้นด้วย F8F8 หรือไม่ | |
| Service UUID ในสัญญาณโฆษณา | |
| พบ `F0080001…` หรือ `F0020001…` หรือไม่ | |
| พบ `AE00`, `180A`, `180F`, `180D` หรือไม่ | |
| เวอร์ชันเฟิร์มแวร์และเลขอุปกรณ์ | |

## 4. ด่านตัดสินใจ

| ด่าน | คำถาม | ผ่านเมื่อ | ถ้าไม่ผ่าน |
|---|---|---|---|
| 1 | LOOP เป็นเครื่องตระกูล Veepoo หรือไม่ | พบ `0xF8F8` และ service `F008…` หรือ `F002…` | หยุดทาง SDK แล้วถาม MAJDOMO ว่าใช้ผู้ผลิตรายใด |
| 2 | SDK ใช้กับเครื่องนี้ได้หรือไม่ | แอปตรวจสอบของเรายืนยันรหัสผ่าน อ่านเลขอุปกรณ์และรายการฟังก์ชันได้ และไม่ถูกตัดการเชื่อมต่อ | ขอสิทธิ์ให้เลขอุปกรณ์นี้จาก Veepoo |
| 3 | มีสิทธิ์นำ SDK มาใช้หรือไม่ | มีคำยืนยันเป็นลายลักษณ์อักษรจาก Veepoo | ไม่เผยแพร่แอปที่มี SDK ใช้ช่องทางสำรอง |
| 4 | ค่าที่อ่านถูกต้องหรือไม่ | ตรงกับ G Band ตามเกณฑ์หัวข้อ 9 | คงสถานะ UNKNOWN หรือ PARTIALLY_SUPPORTED |

## 5. ลำดับการเชื่อมต่อ

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Scanning: กดค้นหา
  Idle --> Connecting: ต่อเครื่องเดิม
  Scanning --> Connecting: เลือกเครื่อง
  Connecting --> Verifying: GATT และ Notify พร้อม
  Verifying --> ReadingCapabilities: รหัสผ่านถูกต้อง
  ReadingCapabilities --> Ready: ได้รายการฟังก์ชันครบ
  Ready --> Syncing: ซิงก์
  Syncing --> Ready
  Verifying --> Rejected: รหัสผิดหรือถูกปฏิเสธสิทธิ์
  Connecting --> Lost: หมดเวลา
  Verifying --> Lost: สัญญาณหลุด
  ReadingCapabilities --> Lost: สัญญาณหลุด
  Ready --> Lost: สัญญาณหลุด
  Syncing --> Lost: สัญญาณหลุด
  Lost --> Connecting: ต่อใหม่ตามรอบ
  Rejected --> Idle
```

ทุกสถานะกลับไป Idle ได้เมื่อผู้ใช้กดยกเลิก

**โหมดตรวจสอบใน Phase 3** ใช้ลำดับเดียวกันโดยไม่มี SDK จึงไม่ยืนยันรหัสผ่าน และสมัครรับ Notify เฉพาะชีพจรมาตรฐานเมื่อผู้ใช้กดวัดใน PWA (หัวข้อ 1.2) ขั้น Verifying คือการสำรวจรายการ GATT และขั้น ReadingCapabilities คือการลองอ่านทุกช่องที่มีคุณสมบัติ Read ผลที่บันทึกคืออ่านได้หรือไม่และกี่ไบต์ ส่วนค่าที่เก็บมีเฉพาะรุ่น เฟิร์มแวร์ และแบตเตอรี่จากช่องมาตรฐาน `180A` และ `180F` ช่องที่ระบุตัวเครื่อง เช่น หมายเลขเครื่อง ไม่ถูกอ่าน Ready ในโหมดนี้หมายถึงอ่านรายการครบ **ไม่ได้หมายถึงอ่านค่าสุขภาพได้**

- หน้าจอแสดงคำว่า **"เชื่อมต่อแล้ว" เฉพาะสถานะ Ready และ Syncing** ก่อนหน้านั้นแสดง "กำลังเชื่อมต่อ"
- รหัสผ่านเริ่มต้นในเอกสาร SDK คือ [`0000`](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L383-L385) ถ้าผู้ใช้เคยเปลี่ยน แอปต้องถามผู้ใช้ ห้ามไล่เดา
- เครื่องบางรุ่นให้[กดยืนยันบนอุปกรณ์](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L309-L352)เมื่อเชื่อมครั้งแรก LOOP เป็นแบบนี้หรือไม่ยัง UNKNOWN
- SDK [ตั้งเวลาเครื่อง](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L383-L385)ตอนยืนยันรหัสผ่าน และต้องส่ง[เพศ ส่วนสูง น้ำหนัก อายุ](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L776-L783)ลงสายรัดก่อนอ่านก้าว เพราะใช้[คำนวณระยะทางและแคลอรี](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L929) ต้องแจ้งผู้ใช้ก่อนเชื่อมครั้งแรก และควรใช้ค่าเดียวกับใน G Band

## 6. กฎการสั่งงานเครื่อง

1. **ทำทีละคำสั่ง** SDK [ไม่รองรับคำสั่งพร้อมกัน](https://github.com/HBandSDK/iOS_Ble_SDK/blob/c72c5dcb689341967c04cee334d80b969c0eb679/iOS_sdk_source/doc/VeepooSDK%20iOS%20Api.md?plain=1#L52) ทุกคำสั่งต้องผ่านคิวเดียว
2. **ห้ามเชื่อมพร้อม G Band** เอกสารเตือนว่า iOS ยอมให้[หลายแอปเชื่อมเครื่องเดียวกัน](https://github.com/HBandSDK/iOS_Ble_SDK/blob/c72c5dcb689341967c04cee334d80b969c0eb679/iOS_sdk_source/doc/VeepooSDK%20iOS%20Api.md?plain=1#L54) และอาจเกิดลูปอ่านข้อมูล
3. **ต่อใหม่เองเป็นรอบ** 5, 15, 60 วินาที แล้วหยุดรอผู้ใช้ SDK บางแพลตฟอร์ม[ไม่ต่อใหม่ให้](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L166)
4. **ห้ามมีคำสั่งอันตรายในโมดูล** ได้แก่ อัปเดตเฟิร์มแวร์ ([ไฟล์ผิดรุ่นทำให้เครื่องเสียถาวร](https://github.com/HBandSDK/uni-appSDK/blob/73687b177fdb6f7e92e85bbcbf2d076acb59d103/README.md?plain=1#L75)), [ล้างข้อมูล](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L17024-L17041), ปิดเครื่อง และเปลี่ยนรหัสผ่าน
5. **แยกโหมดตรวจสอบออกจากโหมด SDK** ตัวสำรวจ GATT ใช้บลูทูธของระบบโดยตรงและอ่านอย่างเดียว ยกเว้นการขอรับชีพจรมาตรฐานในหัวข้อ 1.2 ห้ามทำงานพร้อม SDK

## 7. การอ่านข้อมูลย้อนหลัง

**ปริมาณ** ข้อมูลรายวันแบ่งเป็นช่วง 5 นาที [สูงสุด 288 ช่วงต่อวัน](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L1331) จำนวนวันที่อ่านย้อนหลังได้[ขึ้นกับรุ่น](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L1064) เอกสารระบุ [1–7 วัน ค่าเริ่มต้น 3 วัน](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L957) จึงตั้งต้นที่ซิงก์อย่างน้อยทุก 2 วัน และแจ้งเตือนเมื่อไม่ได้ซิงก์เกิน 48 ชั่วโมง ถ้าอ่านค่าจาก LOOP แล้วพบว่าเก็บได้น้อยกว่า 3 วัน ต้องลดระยะนี้ลง

**อ่านต่อจากเดิม** จำตำแหน่งช่วงล่าสุดแล้วอ่านต่อ โดยอ่านช่วงสุดท้ายซ้ำหนึ่งครั้งเพราะอาจยังวัดไม่ครบ

**เวลา** SDK ส่งปี เดือน วัน ชั่วโมง นาที วินาที โดยไม่มีเขตเวลา แอปต้องเติมเขตเวลาเองและเก็บเวลาดิบไว้ตรวจย้อนหลัง โค้ดตัวอย่าง iOS ตั้งเขตเวลาเป็น [`Asia/Shanghai`](https://github.com/HBandSDK/iOS_Ble_SDK/blob/c72c5dcb689341967c04cee334d80b969c0eb679/iOS_sdk_source/doc/VeepooSDK%20iOS%20Api.md?plain=1#L3778) ถ้าคัดลอกมาตรง ๆ เวลาจะเพี้ยน 1 ชั่วโมงในไทย

**ค่าที่ไม่ใช่ข้อมูล** `0` และ `255` หมายถึงไม่มีค่าในหลายช่องข้อมูล เช่น [RR](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L6281) และ [HRV ขณะวัด ECG](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L2697) และค่าเสริมของออกซิเจนในเลือดเป็น 0 ได้เมื่อ[ยังไม่ได้รับสิทธิ์](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L7844-L7863) ต้องเก็บเป็น "ไม่มีข้อมูล" ห้ามแสดงเป็น 0

**ระยะการนอน** [รหัสต่างกันตามรุ่น](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L1124) ห้ามใช้ตารางเดียวแปลงทั้งสองแบบ

| รหัส | แบบปกติ (ตัวละ 5 นาที) | แบบละเอียด (ตัวละ 1 นาที) |
|---|---|---|
| 0 | ตื้น | ลึก |
| 1 | ลึก | ตื้น |
| 2 | ตื่น | REM |
| 3 | – | นอนไม่หลับ (เก็บเป็น awake พร้อมรหัสเดิม) |
| 4 | – | ตื่น |

**การออกกำลังกาย** รุ่นไม่มีจอที่รายงาน `motionModeType` เป็น 4, 5 หรือ 6 [เริ่มออกกำลังกายได้จากแอปเท่านั้น](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L968) ถ้า LOOP เป็นแบบนี้ isoop ต้องมีปุ่มเริ่มและหยุดเอง

## 8. การทำงานเบื้องหลัง

| ระบบ | ต้องใช้ | ข้อจำกัด |
|---|---|---|
| iOS 16.4 ขึ้นไป | โหมดเบื้องหลัง `bluetooth-central` และการกู้คืนสถานะของ Core Bluetooth | iOS ไม่รับประกันเวลาทำงาน และ SDK รองรับการกู้คืนสถานะหรือไม่ยัง UNKNOWN |
| Android 8 ขึ้นไป | สิทธิ์ `BLUETOOTH_SCAN` และ `BLUETOOTH_CONNECT` (Android 12+) หรือ[สิทธิ์ตำแหน่งเพื่อค้นหาอุปกรณ์](https://developer.android.com/develop/connectivity/bluetooth/bt-permissions) (Android 8–11), foreground service ชนิด `connectedDevice` (Android 14+) | ผู้ผลิตมือถือบางรายหยุดแอปเบื้องหลังเข้มกว่ามาตรฐาน |

การออกแบบจึงไม่พึ่งการซิงก์เบื้องหลังเพียงอย่างเดียว แอปซิงก์ทุกครั้งที่เปิด และใช้การซิงก์เบื้องหลังเป็นส่วนเสริม

เฟรมเวิร์ก iOS ของผู้ผลิต[มีเฉพาะชุดสำหรับ iPhone จริง](https://github.com/HBandSDK/iOS_Ble_SDK/blob/c72c5dcb689341967c04cee334d80b969c0eb679/iOS_sdk_source/Framework/2.2.XX.15/VeepooBleSDK.framework/Info.plist) จึงรันในโปรแกรมจำลอง (Simulator) ไม่ได้ การพัฒนา iOS ต้องมี Mac, Xcode และ iPhone จริง

## 9. แผนทดสอบกับเครื่องจริง

ทุกข้อมีสถานะ **ยังไม่ทดสอบ** ตัวเลขในเกณฑ์เป็นเป้าหมายของโปรเจกต์

| # | การทดสอบ | วิธีทำ | เกณฑ์ผ่าน |
|---|---|---|---|
| 1 | ค้นหาอุปกรณ์ | สแกน 10 ครั้งที่ระยะ 1 เมตร | พบทุกครั้งภายใน 15 วินาที ไม่มีรายการซ้ำ |
| 2 | เชื่อมต่อ | เชื่อมและยกเลิก 10 รอบ | สำเร็จอย่างน้อย 9 รอบ หน้าจอตรงกับสถานะจริงทุกครั้ง |
| 3 | อ่าน GATT Services | ใช้โหมดตรวจสอบ | รายการตรงกับ nRF Connect |
| 4 | อ่าน Characteristics | อ่านเฉพาะที่มีคุณสมบัติ Read | ได้ค่าหรือข้อผิดพลาดที่บันทึกไว้ ไม่มีการเขียนลงเครื่อง |
| 5 | รับ Notification | สั่งวัดชีพจรสด 60 วินาที | ได้ค่าต่อเนื่อง หยุดแล้วไม่มีค่าใหม่ |
| 6 | ยกเลิกการเชื่อมต่อ | กดยกเลิกระหว่างว่างและระหว่างซิงก์ | สถานะเปลี่ยนทันที ข้อมูลที่ได้แล้วไม่หาย |
| 7 | เชื่อมต่อใหม่ | ปิดแล้วเปิดแอป | ต่อเครื่องเดิมได้โดยไม่ต้องสแกนใหม่ |
| 8 | ออกนอกระยะ | เดินออกจนหลุด รอ 10 นาที แล้วกลับมา | ขึ้น "ขาดการเชื่อมต่อ" และต่อใหม่ได้ภายใน 60 วินาทีเมื่อแอปเปิดอยู่ |
| 9 | ปิดและเปิดบลูทูธ | สลับระหว่างซิงก์ | แจ้งข้อผิดพลาดชัดเจน แล้วซิงก์ต่อจากจุดเดิม |
| 10 | การจัดเก็บ | ซิงก์ ปิดแอป เปิดใหม่ | จำนวนระเบียนเท่าเดิม ไฟล์ฐานข้อมูลเปิดอ่านไม่ได้ถ้าไม่มีกุญแจ |
| 11 | เวลา | วัดชีพจรพร้อมจดเวลา แล้วเปลี่ยนเขตเวลามือถือและซิงก์ซ้ำ | เวลาคลาดไม่เกินหนึ่งช่วง 5 นาที ระเบียนเก่าไม่เลื่อน |
| 12 | ข้อมูลซ้ำ | ซิงก์ติดกัน 3 ครั้ง | จำนวนระเบียนไม่เพิ่ม ยกเว้นช่วงเวลาใหม่ |

**ตรวจความถูกต้อง** หลังผ่าน 12 ข้อ ให้เทียบกับ G Band อย่างน้อย 3 วัน สุ่ม 20 ช่วงต่อชนิดข้อมูล ชีพจร ออกซิเจน และจำนวนก้าวต้องเท่ากัน เวลานอนรวมต่างไม่เกิน 5 นาที แล้วจึงเปลี่ยนสถานะเป็น CONFIRMED พร้อมบันทึกหลักฐาน

การตรงกับ G Band แปลว่าเราอ่านค่าจากเครื่องได้ถูก ไม่ได้แปลว่าเซนเซอร์แม่นยำทางการแพทย์

## 10. ความเสี่ยงของ SDK

| ความเสี่ยง | หลักฐาน | วิธีรับมือ |
|---|---|---|
| **ถูกตัดการเชื่อมต่อจากเซิร์ฟเวอร์** ถ้าเลขอุปกรณ์ไม่ได้รับสิทธิ์ฟังก์ชันพื้นฐาน | [เอกสาร HarmonyOS ภาคผนวก C](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L7844-L7863) ส่วน Android และ iOS พบร่องรอยกลไกคล้ายกัน แต่ยังไม่ทดสอบ | ขอสิทธิ์เป็นลายลักษณ์อักษร (ด่าน 3) และมีช่องทางสำรอง |
| **สิทธิ์ใช้ SDK ไม่ชัด** ไฟล์ [LICENSE เป็น Apache-2.0](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/LICENSE#L1-L3) แต่ README ระบุว่า[สำหรับลูกค้าที่ร่วมงานเท่านั้น](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/README.md?plain=1#L2-L3) | เอกสารของผู้ผลิตขัดกันเอง | ขอคำยืนยันก่อนเผยแพร่ |
| **SDK ส่งข้อมูลออกเซิร์ฟเวอร์** `vphband.com:9001` | [เอกสาร uni-app](https://github.com/HBandSDK/uni-appSDK/blob/73687b177fdb6f7e92e85bbcbf2d076acb59d103/docs/VeepooUniAppSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L967) ซึ่งขอไม่ให้บล็อก และการอ่านไบนารี Android ของเรา พบฟิลด์ชื่อแอป รุ่นมือถือ เลขอุปกรณ์ เวอร์ชัน และ **MAC** ไม่พบค่าสุขภาพในคำขอนี้ | ดักดูทราฟฟิกจริงใน Phase 3 แจ้งและขอความยินยอมก่อนเชื่อม |
| **ฟีเจอร์แบบเสียเงิน** เช่น [ผลวิเคราะห์ ECG](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L4984), [อัตราหายใจและค่าเสริมออกซิเจน](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L1272-L1291), [กราฟวิเคราะห์ HRV](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L6268) | เอกสาร WeChat | ใช้เฉพาะค่าพื้นฐาน คำนวณ HRV เองจาก RR ไม่ข้ามระบบสิทธิ์ |
| **ผูกกับผู้ผลิตรายเดียว** | – | ห่อ SDK ไว้หลัง `DeviceAdapter` เปลี่ยนได้โดยไม่แก้ส่วนอื่น |

การอ่านไบนารีทำเพื่อดูว่า SDK ส่งข้อมูลอะไรออกไปเท่านั้น ไม่ได้ดัดแปลง SDK และไม่ได้ข้ามระบบสิทธิ์

## 11. สิ่งที่ต้องขอจากผู้ผลิต

1. คำยืนยันว่าใช้ SDK ในแอป isoop บน iOS และ Android ได้ รวมถึงการเผยแพร่บนสโตร์
2. เลขอุปกรณ์ รุ่นชิป และเฟิร์มแวร์ที่รองรับของ MAJDOMO LOOP
3. รายการฟังก์ชันที่เปิดให้เลขอุปกรณ์นี้ และค่าใช้จ่ายของฟังก์ชันเสริม โดยเฉพาะ ECG
4. นิยามข้อมูล: HRV ใช้วิธีใด, แคลอรีเป็น Active หรือ Total, สเกลความเครียด, อุณหภูมิผิวหรือร่างกาย
5. รายการเซิร์ฟเวอร์ที่ SDK เรียก ข้อมูลที่ส่ง ระยะเวลาเก็บ ประเทศที่เก็บ และวิธีปิด
6. Privacy Manifest (`PrivacyInfo.xcprivacy`) ของเฟรมเวิร์ก iOS ซึ่งยังไม่พบในชุดที่เผยแพร่
7. รายงานทดสอบความแม่นยำและใบรับรองเครื่องมือแพทย์ (ถ้ามี) ของชีพจร ออกซิเจน ECG และความดัน

**ช่องทางติดต่อที่พบ** (จากข้อมูลสาธารณะ ยังไม่ยืนยันว่ามีผู้ตอบ)

| ถึง | ช่องทาง |
|---|---|
| Veepoo | เว็บไซต์ [veepoo.net](https://www.veepoo.net/), อีเมลผู้พัฒนา G Band บน Google Play `veepooandroid@gmail.com` ([ที่มา](https://appwisp.com/app/android/com.vpgband.app)) หรือเปิดหัวข้อใน [GitHub ของ SDK](https://github.com/HBandSDK) |
| MAJDOMO ประเทศไทย | [Facebook Majdomo.th](https://www.facebook.com/p/Majdomoth-61578875795685/), อีเมล `majdomo.eco@gmail.com` หรือร้านที่คุณซื้อ |

ถ้าเปิดหัวข้อใน GitHub ข้อความจะเป็นสาธารณะ อย่าใส่ MAC, เลขเครื่อง หรือข้อมูลสุขภาพ

**ร่างข้อความถึง Veepoo**

> Subject: SDK permission and device authorization for MAJDOMO LOOP
>
> Hello, I am developing isoop, a personal health app for iOS and Android. I own a MAJDOMO LOOP band, which is used with your G Band app, and I would like to connect it with your official SDK (github.com/HBandSDK).
>
> Could you please confirm:
> 1. Whether I may use and distribute the SDK in my app, including on the App Store and Google Play. The repositories carry an Apache-2.0 license, while the README says the SDK is for cooperative customers only.
> 2. Whether device number [device number or "unknown"], firmware [version], is authorized for basic functions, and what is needed to enable ECG.
> 3. How the HRV value is calculated (RMSSD, SDNN or other), and whether calories are active or total.
> 4. Which servers the SDK contacts, what data it sends, how long you keep it, and in which country.
> 5. Whether you can provide a privacy manifest and a simulator build for the iOS framework.
>
> Thank you.

**ร่างข้อความถึง MAJDOMO ประเทศไทย**

> สวัสดีครับ/ค่ะ ใช้งาน MAJDOMO LOOP รุ่นปกติอยู่ และกำลังพัฒนาแอปสุขภาพส่วนตัวที่เชื่อมกับสายรัดโดยตรง ขอสอบถามว่า
> 1. ผู้ผลิตตัวเครื่องและรุ่นโรงงานคืออะไร เลขอุปกรณ์ (device number) ของรุ่นนี้คือเลขใด
> 2. มีเอกสาร SDK หรือช่องทางติดต่อฝ่ายเทคนิคสำหรับนักพัฒนาหรือไม่
> 3. ฟังก์ชัน ECG ความดัน และออกซิเจนในเลือดของรุ่นนี้มีผลทดสอบหรือใบรับรองใดบ้าง
