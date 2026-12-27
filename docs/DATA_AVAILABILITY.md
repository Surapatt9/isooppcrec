# DATA_AVAILABILITY — ข้อมูลใดใช้ได้จริง

สถานะ: Phase 1 · 26 ธันวาคม 2026

**ยังไม่มีรายการใดเป็น CONFIRMED เพราะยังไม่ได้อ่านค่าจาก LOOP เครื่องจริง** การที่ SDK มีคำสั่งอ่านค่า ไม่ได้แปลว่า LOOP ส่งค่านั้นได้

## ความหมายของสถานะ

| สถานะ | ใช้เมื่อ | หน้าจอแสดง |
|---|---|---|
| CONFIRMED | อ่านได้จาก LOOP จริงและตรงกับ G Band ตามเกณฑ์ใน DEVICE_INTEGRATION หัวข้อ 9 | ค่าจริง เวลา และแหล่งที่มา |
| PARTIALLY_SUPPORTED | อ่านได้บางส่วน เช่น HRV เฉพาะกลางคืน | ค่าที่มี พร้อมบอกว่าขาดอะไร |
| NOT_SUPPORTED | อุปกรณ์วัดไม่ได้ หรือโปรเจกต์ไม่ยอมรับค่านั้น | "อุปกรณ์นี้ไม่รองรับ" |
| UNKNOWN | ยังไม่มีผลทดสอบ | "ยังไม่ยืนยัน" ไม่มีตัวเลข |
| MANUAL_ENTRY | ผู้ใช้กรอกเอง | ค่า พร้อมป้าย "กรอกเอง" |

## MAJDOMO LOOP — 16 ชนิดข้อมูล

| ข้อมูล | สถานะ | SDK มีให้หรือไม่ (จากเอกสาร) | สิ่งที่ต้องตรวจบนเครื่อง |
|---|---|---|---|
| Heart Rate | UNKNOWN | มี [รายช่วง 5 นาที](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L1236-L1300) และแบบสดเมื่อสั่งวัด | ความถี่ที่ LOOP บันทึกจริง และมีช่องมาตรฐาน `180D` หรือไม่ ถ้ามี PWA วัดสดได้เลย (DEVICE_INTEGRATION หัวข้อ 1.2) |
| Resting Heart Rate | UNKNOWN | **ไม่พบช่องค่านี้** ต้องคำนวณเองจากชีพจรขณะหลับและติดป้าย "คำนวณ" | มีชีพจรช่วงหลับเพียงพอหรือไม่ |
| HRV | UNKNOWN | มีค่า HRV และช่วงห่างการเต้นดิบ (RR) โดย[ขึ้นกับรุ่น](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L962)ว่าวัดพร้อมออกซิเจน พร้อม ECG หรือทั้งวัน | `HRVType` ของ LOOP และวิธีคำนวณค่าของผู้ผลิต |
| Blood Oxygen | UNKNOWN | มีค่าหลัก ค่าเสริมเช่นการหยุดหายใจ[ต้องได้สิทธิ์](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L1272-L1291) | วัดทั้งคืนหรือเฉพาะเมื่อสั่ง |
| Sleep Duration | UNKNOWN | มี | ตรงกับ G Band หรือไม่ |
| Sleep Stages | UNKNOWN | มีหลับตื้นและลึก [REM มีเฉพาะแบบละเอียด](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L1124) | LOOP เป็นแบบใด |
| Steps | UNKNOWN | มี | ตรงกับ G Band หรือไม่ |
| Distance | UNKNOWN | มี เป็นค่าประมาณจากเครื่อง | ความคลาดเคลื่อนเทียบเส้นทางจริง |
| Calories | UNKNOWN | มี แต่เอกสาร[ไม่ระบุว่า Active หรือ Total](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L1127-L1160) | นิยามจากผู้ผลิต ก่อนนั้นห้ามติดป้าย Active |
| Activity | UNKNOWN | มีระดับการเคลื่อนไหวราย 5 นาที | ใช้คำนวณ Active Minutes ได้หรือไม่ |
| Workout | UNKNOWN | มี รุ่นไม่มีจออาจ[เริ่มจากแอปเท่านั้น](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L968) | `motionModeType` ของ LOOP |
| Stress | UNKNOWN | มี เป็น[คะแนน 0–100 ของผู้ผลิต](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L2632) | รองรับหรือไม่ และวัดอัตโนมัติหรือไม่ |
| Skin Temperature | UNKNOWN | มี[ขึ้นกับรุ่น](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L977) | ค่าผิวหรือค่าร่างกายที่ประมาณขึ้น |
| Blood Pressure | MANUAL_ENTRY | มีค่า [หลายชนิดตามรุ่น](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L315) LOOP ไม่มีหลักฐานว่าใช้ผ้าพันแขน | ไม่แสดงเป็นผลวัดจนกว่าจะมีรายงานความแม่นยำ |
| ECG | UNKNOWN | มีคลื่นระหว่างวัด ส่วน[ผลวิเคราะห์ต้องซื้อสิทธิ์](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L4984) | [`isSupportECG`](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L2606) และ[อัตราสุ่มสัญญาณ](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L2680-L2686) |
| Battery Level | UNKNOWN | มี เป็น[เปอร์เซ็นต์หรือระดับ 0–4](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L673-L675) ตามรุ่น | หน่วยที่ LOOP รายงาน |

## ข้อมูลอื่นที่โปรเจกต์ต้องใช้

| ข้อมูล | จาก LOOP | แหล่งที่ใช้แทน |
|---|---|---|
| Blood Glucose | **NOT_SUPPORTED** | เครื่องเจาะปลายนิ้ว, CGM, Apple Health, Health Connect หรือกรอกเอง |
| Uric Acid, Lipids | **NOT_SUPPORTED** | ผลแล็บที่ผู้ใช้กรอกเอง |
| Respiratory Rate | UNKNOWN (ต้องได้สิทธิ์จากผู้ผลิต) | Apple Health, Health Connect |
| Weight, Body Fat | ไม่เกี่ยวข้อง | Apple Health, Health Connect หรือกรอกเอง |
| GPS ของการออกกำลังกาย | UNKNOWN | GPS ของมือถือ |

**ทำไมน้ำตาลเป็น NOT_SUPPORTED ทั้งที่ SDK มีช่องค่านี้** FDA สหรัฐฯ [เตือน](https://www.fda.gov/medical-devices/safety-communications/do-not-use-smartwatches-or-smart-rings-measure-blood-glucose-levels-fda-safety-communication)ว่ายังไม่เคยอนุญาตนาฬิกาหรือแหวนใดที่วัดน้ำตาลได้เองโดยไม่เจาะผิวหนัง และค่าที่ผิดอาจนำไปสู่การใช้ยาผิดจนเป็นอันตรายถึงชีวิต ฐานข้อมูลของเราจึงปฏิเสธค่าน้ำตาลที่มาจาก LOOP โดยตรง

## กฎของ HRV

1. ทุกค่าต้องระบุวิธี: SDNN, RMSSD, RR ดิบ หรือ "ค่าผู้ผลิตไม่ระบุวิธี"
2. Apple Health มีเฉพาะ SDNN ส่วน Health Connect มีเฉพาะ RMSSD จึง**ไม่นำสองแหล่งมาต่อเป็นกราฟเส้นเดียวกัน**
3. ถ้า LOOP ให้ RR ได้ แอปคำนวณ RMSSD และ SDNN เองจากช่วงหลับ RR ของ SDK ละเอียด 10 มิลลิวินาที จึงต้องทดสอบว่าเพียงพอก่อนใช้ให้คะแนน
4. ค่าผู้ผลิตที่ไม่ระบุวิธีแสดงแยก และไม่ใช้คำนวณ Recovery

## ที่มาของคะแนนที่ระบบคำนวณเอง

| คะแนน | ต้องมี | ถ้าขาด |
|---|---|---|
| Sleep Score | เวลานอนรวม และเวลาเข้านอน-ตื่น | ไม่แสดงคะแนน |
| Recovery Score | HRV หรือชีพจรขณะพักอย่างน้อยหนึ่งอย่าง การนอน และค่าฐานส่วนตัว 14 คืน | แสดง "กำลังเก็บข้อมูล x จาก 14 คืน" |
| Health Score | คะแนน Sleep, Recovery และ Activity ครบทั้ง 3 หมวด | แสดงคะแนนรายหมวดแทน |

สูตรอยู่ใน SYSTEM_ARCHITECTURE หัวข้อ 7
