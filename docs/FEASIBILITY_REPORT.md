# FEASIBILITY_REPORT — รายงานความเป็นไปได้

สถานะ: ผลงานรอบแรกของ Phase 1 · 26 ธันวาคม 2026

ตรวจจากเอกสารและ SDK ของผู้ผลิต **ยังไม่ได้ทดสอบกับ LOOP เครื่องจริง และยังไม่ได้เขียนโค้ดแอป**

> หลังรายงานนี้ คุณเลือกให้แอปเป็น PWA ผลสรุปเรื่องการเชื่อม LOOP ด้านล่างเป็นของแอป native เพราะ SDK ของ Veepoo ใช้ในเว็บไม่ได้ ดูความต่างใน SYSTEM_ARCHITECTURE หัวข้อ 2

## สรุปผล

**การเชื่อม MAJDOMO LOOP เข้ากับ isoop โดยตรงน่าจะทำได้** โดยใช้ SDK ทางการของ Veepoo บริษัทที่อยู่เบื้องหลังแอป G Band ผู้ใช้ไม่ต้องเปิด G Band ไม่ต้องใช้ Apple Health เป็นตัวกลาง และเราไม่ต้องถอดรหัสโปรโตคอลเอง

ยังสรุปว่า "ทำได้" ไม่ได้ จนกว่าจะรู้คำตอบ 3 ข้อนี้:

1. **LOOP ของคุณเป็นเครื่องตระกูล Veepoo หรือไม่** คุณตรวจเองได้ด้วยแอปฟรี (หัวข้อ 4)
2. **SDK ยอมทำงานกับ LOOP หรือไม่** SDK อาจตัดการเชื่อมต่อ ถ้าเซิร์ฟเวอร์ Veepoo ไม่ให้สิทธิ์รุ่นนี้
3. **Veepoo อนุญาตให้ใช้ SDK ในแอปนี้หรือไม่** เอกสารของบริษัทขัดกันเอง จึงต้องขอคำยืนยันเป็นลายลักษณ์อักษร

### ระบบใดทำได้ ระบบใดมีข้อจำกัด

"ทำได้" หมายถึงเอกสารทางการรองรับ ยังไม่ได้ทดสอบจริง

| ระบบ | ผล | เงื่อนไขหรือข้อจำกัดหลัก |
|---|---|---|
| เชื่อม LOOP โดยตรง | มีเงื่อนไข | ต้องได้คำตอบ 3 ข้อด้านบน |
| ข้อมูลย้อนหลังจาก LOOP | มีเงื่อนไข | SDK อ่านได้ [1–7 วันตามรุ่น ค่าเริ่มต้น 3 วัน](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L957) |
| ชีพจรสดจาก LOOP | มีเงื่อนไข | SDK มี[คำสั่งวัดสด](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L2164-L2168) ต้องทดสอบบนเครื่อง |
| ECG จาก LOOP | มีเงื่อนไข | เห็นคลื่นได้ถ้ารุ่นนี้รองรับ ส่วน[ผลวิเคราะห์ของผู้ผลิตต้องซื้อสิทธิ์](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L4984) |
| ความดันจาก LOOP | ไม่ใช้เป็นผลวัด | ไม่พบผลทดสอบความแม่นยำ ให้กรอกค่าจากเครื่องวัดความดัน |
| น้ำตาล กรดยูริก และไขมันจาก LOOP | **ทำไม่ได้** | FDA สหรัฐฯ [ยังไม่เคยอนุญาต](https://www.fda.gov/medical-devices/safety-communications/do-not-use-smartwatches-or-smart-rings-measure-blood-glucose-levels-fda-safety-communication)นาฬิกาหรือแหวนที่วัดน้ำตาลเองโดยไม่เจาะผิวหนัง ส่วนกรดยูริกและไขมันไม่พบหลักฐานความแม่นยำ ใช้เครื่องตรวจหรือกรอกเอง |
| Apple Health | ทำได้ | แอปอื่นเขียน ECG และอุณหภูมิข้อมือขณะหลับไม่ได้ |
| Android Health Connect | ทำได้ | อ่านย้อนหลัง 30 วันก่อนวันให้สิทธิ์ นานกว่านั้นต้องขอสิทธิ์เพิ่ม |
| Strava | ทำได้บางส่วน | ส่งกิจกรรมออกได้ แต่ห้ามนำข้อมูล Strava มาใช้กับ AI หรือรวมกับแหล่งอื่น |
| ฐานข้อมูลกลาง กราฟ ประวัติ และส่งออก CSV/PDF | ทำได้ | – |
| Sleep, Recovery และ Health Score | ทำได้ | Recovery ต้องเก็บข้อมูลก่อน 14 คืน และสูตรยังไม่ผ่านการตรวจทางวิทยาศาสตร์ |
| AI วิเคราะห์และแชต | ทำได้ | ต้องยินยอมก่อน และใช้ได้เฉพาะข้อมูลจาก LOOP กับค่าที่กรอกเองในช่วงแรก |
| แจ้งเตือนอัจฉริยะ | ทำได้ | ข้อมูลมาเป็นรอบ จึงไม่ใช่เครื่องเฝ้าระวังเหตุฉุกเฉิน |

### 3 เรื่องที่ต้องต่างจาก Master Prompt

| ที่ขอ | เหตุผลที่ทำตามไม่ได้ | สิ่งที่เสนอแทน |
|---|---|---|
| รวมข้อมูล Strava ในฐานข้อมูลกลางและให้ AI วิเคราะห์ | นโยบาย Strava ข้อ 5.3 และ 5.4 ห้ามทั้งสองอย่าง | ใช้ Strava เป็นปลายทางรับกิจกรรมเท่านั้น |
| ให้ AI วิเคราะห์ข้อมูลจาก Apple Health | สัญญานักพัฒนา Apple จำกัดผู้รับข้อมูล และยังไม่ชัดว่าบริการ AI เข้าเงื่อนไข | วิเคราะห์ด้วยสถิติในมือถือก่อน และถาม Apple ก่อน Phase 5 |
| เก็บข้อมูลจากทุกแหล่งไว้ระยะยาว | Strava ให้เก็บแคชได้ไม่เกิน 7 วัน | เก็บระยะยาวได้ทุกแหล่ง ยกเว้น Strava |

รายละเอียดอยู่ใน PLATFORM_INTEGRATION หัวข้อ 4–6

## 1. ความเป็นไปได้ในการเชื่อมต่อโดยตรง

### หลักฐานที่นำมาสู่ข้อสรุป

| # | ข้อเท็จจริง | ที่มา |
|---|---|---|
| 1 | LOOP ใช้งานกับแอป G Band | คุณแจ้ง และ[ผู้ขาย](https://www.tiktok.com/@majdomo.vn.store/video/7658280668836728085)ระบุตรงกัน |
| 2 | G Band บน Google Play เผยแพร่โดย Shenzhen Veepoo Technology | [หน้ารวมข้อมูลแอป](https://appwisp.com/app/android/com.vpgband.app) |
| 3 | เอกสาร SDK ของ Veepoo อ้างถึงแอป G Band โดยตรง | [เอกสารผู้ผลิต](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/docs/VeepooWeiXinSDK%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3.md?plain=1#L1206) |
| 4 | Veepoo เปิด SDK บน [GitHub](https://github.com/HBandSDK) ทั้ง iOS และ Android อัปเดตล่าสุดเดือนธันวาคม 2026 | ซอร์สของผู้ผลิต |
| 5 | SDK มีรหัสสำหรับ[สายรัดไม่มีจอ](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L665) ซึ่งเป็นลักษณะของ LOOP | เอกสารผู้ผลิต |

จาก 5 ข้อนี้**อนุมาน**ว่า LOOP เป็นเครื่องตระกูล Veepoo แต่ยังไม่มีหลักฐานจากตัวเครื่อง มีข้อที่ยังไม่ลงตัวหนึ่งข้อ คือ [App Store](https://apps.apple.com/us/app/g-band/id6447599368) แสดงผู้พัฒนา G Band เป็นชื่อบุคคล (家福 张) ไม่ใช่ Veepoo

### ทำไมใช้ SDK ไม่ถอดรหัสเอง

ไม่พบเอกสารโปรโตคอลที่ผู้ผลิตเปิดให้สาธารณะ การแปลแพ็กเก็ตด้วยการเดาอาจทำให้ตัวเลขสุขภาพผิดโดยไม่มีใครรู้ และขัดกับกฎของโปรเจกต์ SDK ตัดปัญหานี้ออก เพราะส่งค่าที่แปลแล้วมาให้

### ความเสี่ยงใหญ่ 3 ข้อ

- **ถูกตัดการเชื่อมต่อ** เอกสาร SDK ฉบับ HarmonyOS ระบุว่า SDK [ตรวจสิทธิ์กับเซิร์ฟเวอร์ Veepoo](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L7844-L7846) ด้วยเลขอุปกรณ์ และรุ่นที่ไม่ได้รับสิทธิ์จะ[เชื่อมต่อไม่สำเร็จซ้ำ ๆ](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L7844-L7863) ฉบับ Android และ iOS มีร่องรอยของกลไกคล้ายกันแต่ยังไม่ได้ทดสอบ
- **สิทธิ์ใช้งานไม่ชัด** ไฟล์สัญญาอนุญาตเป็น [Apache-2.0](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/LICENSE#L1-L3) แต่ README ระบุว่า[สำหรับลูกค้าที่ร่วมงานเท่านั้น](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/README.md?plain=1#L2-L3)
- **SDK ส่งข้อมูลออก** จากการอ่านโค้ดในไฟล์ SDK ฉบับ Android พบส่วนที่ส่งรหัสเครื่อง (MAC) และรุ่นมือถือไปเซิร์ฟเวอร์ Veepoo ไม่พบค่าสุขภาพในคำขอนั้น ต้องยืนยันด้วยการดักดูทราฟฟิกจริงใน Phase 3

วิธีรับมือและความเสี่ยงข้ออื่นอยู่ใน DEVICE_INTEGRATION หัวข้อ 10

### ถ้าเชื่อมโดยตรงไม่ได้ ใช้ช่องทางสำรองตามลำดับนี้

| # | ช่องทาง | ได้อะไร | ข้อจำกัด |
|---|---|---|---|
| 1 | ขอสิทธิ์หรือชื่อผู้ผลิตจาก MAJDOMO และ Veepoo | อาจเปิดทางหลักได้ | ขึ้นกับคำตอบของผู้ผลิต |
| 2 | บริการชีพจรมาตรฐาน `180D` ของ Bluetooth ถ้า LOOP เปิดไว้ | ชีพจรสด | ไม่มีข้อมูลย้อนหลังและการนอน |
| 3 | ให้ G Band เขียนลง Apple Health แล้ว isoop อ่านต่อ | [ผู้ใช้รีวิว](https://mwm.ai/apps/g-band/6447599368)ว่าได้เพียงก้าวและการนอนบางส่วน | ต้องเปิด G Band ซึ่งขัดกับเป้าหมาย ฝั่ง Android ยัง UNKNOWN |
| 4 | กรอกเอง | ค่าที่คุณจดได้ | ไม่อัตโนมัติ |

ส่วนอื่นของแอปใช้งานได้ตามปกติแม้ไม่มี LOOP

## 2. ข้อมูลที่ยืนยันแล้วเกี่ยวกับอุปกรณ์

**ยังไม่มีข้อใดยืนยันจากตัวเครื่อง** ตารางนี้คือสิ่งที่พบจากเอกสาร พร้อมบอกว่าเชื่อถือได้แค่ไหน

- **ผู้ผลิต** = อ่านจากเอกสารหรือซอร์สของ Veepoo โดยตรง เป็นความสามารถของแพลตฟอร์ม ไม่ใช่ของ LOOP
- **ร้านค้า/รีวิว** = อ่านผ่านผลค้นหา อาจเป็นข้อความโฆษณา

| เรื่องที่ต้องตรวจ | สิ่งที่พบ | ที่มา |
|---|---|---|
| ผู้ผลิตตัวเครื่อง | **UNKNOWN** MAJDOMO เป็นแบรนด์ที่ขาย | – |
| รุ่นฮาร์ดแวร์ เฟิร์มแวร์ เวอร์ชัน Bluetooth | **UNKNOWN** | – |
| Bluetooth Low Energy | แพลตฟอร์ม Veepoo สื่อสารผ่าน BLE | ผู้ผลิต |
| GATT Services และ Characteristics | รู้ service ที่แพลตฟอร์มใช้ (DEVICE_INTEGRATION หัวข้อ 2) ของ LOOP **UNKNOWN** | ผู้ผลิต |
| API และ SDK | มี SDK สำหรับ Android, iOS, HarmonyOS, WeChat และ uni-app | ผู้ผลิต |
| ระบบ Cloud | มีเซิร์ฟเวอร์ตรวจสิทธิ์ ไม่พบ API สาธารณะสำหรับดึงข้อมูลสุขภาพ | ผู้ผลิต |
| ช่องทางส่งออกข้อมูล | G Band เขียนลง Apple Health ได้บางส่วน ส่งออกเป็นไฟล์ได้หรือไม่ **UNKNOWN** | ร้านค้า/รีวิว |
| ดึงข้อมูลย้อนหลัง | SDK รองรับ 1–7 วันตามรุ่น ของ LOOP **UNKNOWN** | ผู้ผลิต |
| ข้อมูลเรียลไทม์ | SDK มีคำสั่งวัดชีพจรสด ของ LOOP **UNKNOWN** | ผู้ผลิต |
| แบตเตอรี่ | [125 mAh ใช้ได้ประมาณ 3 วัน](https://notebookspec.com/web/899932-6-smart-band-health-tracker-workout) โพสต์ขายบางแห่งอ้าง 3–7 วัน | ร้านค้า/รีวิว |
| กันน้ำ | [5 ATM / IPX8](https://www.ibeautythailand.com/article/2431/majdomo-loop-smart-watch-band-review) | ร้านค้า/รีวิว |
| ECG | ผู้ขายระบุว่าแตะนิ้ววัด 30 วินาที แต่บทความสเปกบางแห่งไม่ระบุว่ารุ่นปกติมี ECG | ร้านค้า/รีวิว |
| ความดัน น้ำตาล กรดยูริก ไขมัน | ผู้ขายอ้างว่าวัดได้ ไม่พบผลทดสอบอิสระ | ร้านค้า/รีวิว |

**อย่าสับสนกับ LOOP Air** สเปก Bluetooth 5.4, น้ำหนัก 10 กรัม และแบตเตอรี่ 10–15 วันที่พบในอินเทอร์เน็ตเป็นของ [LOOP Air](https://www.lazada.co.th/products/majdomo-loop-air-10g-ecg-5-atm-i16277804994.html) ไม่ใช่รุ่นปกติ

### ช่องทางทางการของ G Band และ Veepoo

| สิ่งที่ค้นหา | ผล |
|---|---|
| Official SDK | **มี** 5 แพลตฟอร์ม ใช้ได้กับแอปนี้ 2 แพลตฟอร์ม คือ [Android](https://github.com/HBandSDK/Android_Ble_SDK) และ [iOS](https://github.com/HBandSDK/iOS_Ble_SDK) |
| Developer API | มีในรูปคำสั่งของ SDK ไม่พบ Web API |
| BLE Protocol Documentation | ไม่พบ |
| Device Integration Documentation | **มี** เอกสาร SDK และแอปตัวอย่าง |
| Manufacturer Cloud API | ไม่พบเอกสารสาธารณะ |
| Developer Support | เอกสารกล่าวถึง[ฝ่ายเทคนิคของ Veepoo](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L7868-L7870) แต่ไม่ระบุช่องทาง ช่องทางที่ลองได้อยู่ใน DEVICE_INTEGRATION หัวข้อ 11 |

**ความเหมาะสมของ SDK** ด้านเทคนิคเหมาะสม เพราะครอบคลุมข้อมูลเกือบทุกชนิดที่ต้องการและยังมีการอัปเดต ด้านสิทธิ์และความเป็นส่วนตัวยังไม่ผ่าน จึงใช้ได้เฉพาะการตรวจสอบภายในจนกว่าจะได้คำยืนยันจาก Veepoo

## 3. ข้อมูลที่ยังไม่ทราบ

ขั้น A, B, C หมายถึงวิธีตรวจในหัวข้อ 4 ส่วนด่านหมายถึง DEVICE_INTEGRATION หัวข้อ 4

| เรื่องที่ต้องตรวจ | บน LOOP | สิ่งที่รู้จากเอกสารผู้ผลิต | วิธีหาคำตอบ |
|---|---|---|---|
| ชื่อ Bluetooth และ Device Name | UNKNOWN | – | ขั้น B |
| BLE Advertisement และ Manufacturer Data | UNKNOWN | เครื่อง Veepoo ส่งรหัสผู้ผลิต [`0xF8F8`](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/QUICKSTART.md?plain=1#L10) | ขั้น B |
| Service UUID และ GATT Services | UNKNOWN | [`F0080001…`](https://github.com/HBandSDK/WeChat_Mini_Program_Ble_SDK/blob/a55e4eed399e890db259bd68f2b420fb4d9c8086/code/demo/WeiXinSDKTSDemo/miniprogram/pages/index/index.ts#L325) หรือ [`F0020001…`](https://github.com/HBandSDK/iOS_Ble_SDK/blob/c72c5dcb689341967c04cee334d80b969c0eb679/iOS_sdk_source/Demo/VeepooBleSDKDemo/VeepooBleSDKDemo/VeepooSDKViewControllers/VPCustomScanManage.swift#L105) | ขั้น B และ C |
| Characteristic UUID และคุณสมบัติ Read, Write, Notify, Indicate | UNKNOWN | SDK จัดการภายใน เอกสารไม่อธิบายหน้าที่รายตัว | ขั้น C |
| การจับคู่ (Pairing) | UNKNOWN | บางรุ่นต้อง[กดยืนยันบนเครื่อง](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L309-L352) | ขั้น C และด่าน 2 |
| Authentication | UNKNOWN | รหัสผ่านเริ่มต้น [`0000`](https://github.com/HBandSDK/Android_Ble_SDK/blob/ceb4b960eda2f77a2bc7e8108a638c9561832e58/android_sdk_source/sdkdoc/VeepooSDK%20Android%20Api.md?plain=1#L383-L385) และการตรวจสิทธิ์ตามเลขอุปกรณ์ | ด่าน 2 |
| Data Packet Format | UNKNOWN | ไม่มีเอกสารสาธารณะ และไม่จำเป็นเมื่อใช้ SDK | ถาม Veepoo |
| Data Encryption | UNKNOWN | SDK HarmonyOS มี[ตัวเลือกเข้ารหัส](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L132) ค่าเริ่มต้นปิด | ถาม Veepoo |
| เฟิร์มแวร์และเลขอุปกรณ์ | UNKNOWN | รูปแบบเวอร์ชันมี[เลขอุปกรณ์ต่อท้าย](https://github.com/HBandSDK/HarmonyOS_BLE_SDK/blob/2e488f36073ae89cbe995731a2047a3adc607b52/docs/API.md?plain=1#L3696) | ขั้น A |
| ข้อมูลสุขภาพชนิดใดอ่านได้ | UNKNOWN 15 จาก 16 ชนิด | DATA_AVAILABILITY | ด่าน 2 และ 4 |
| ความแม่นยำและใบรับรอง (อย., กสทช.) | UNKNOWN | ไม่พบในผลค้นหา | ถาม MAJDOMO |

ชนิดที่ 16 คือความดัน ซึ่งกำหนดเป็น MANUAL_ENTRY

## 4. วิธีตรวจสอบอุปกรณ์จริง

ทำเองได้ด้วยแอปฟรี **nRF Connect** (Nordic Semiconductor) เป็นการอ่านอย่างเดียว ไม่เปลี่ยนค่าในสายรัด

- **ขั้น A** ดูเวอร์ชันเฟิร์มแวร์และเลขอุปกรณ์ใน G Band
- **ขั้น B** สแกนหา LOOP แล้วดูว่ารหัสผู้ผลิตขึ้นต้นด้วย `F8F8` หรือไม่
- **ขั้น C** เชื่อมต่อแล้วถ่ายภาพรายการ service และ characteristic

ถ้าทำได้ขั้นเดียว ให้ทำ**ขั้น B** เพราะบอกได้เร็วที่สุดว่าควรเดินทาง SDK ต่อหรือไม่

ขั้นตอนละเอียด ข้อควรระวัง และแบบบันทึกผลอยู่ใน **DEVICE_INTEGRATION หัวข้อ 3** ซิงก์ G Band ให้เสร็จก่อนเริ่ม และอย่ากดปุ่ม Write, DFU, OTA หรือ Reset

## 5. รายการ SDK, API และ Protocol ที่ต้องใช้

| ใช้ทำอะไร | สิ่งที่ใช้ | ต้องได้อะไรก่อนใช้ |
|---|---|---|
| เชื่อม LOOP บน Android | [Veepoo Android SDK](https://github.com/HBandSDK/Android_Ble_SDK) | คำยืนยันสิทธิ์จาก Veepoo |
| เชื่อม LOOP บน iOS | [Veepoo iOS SDK](https://github.com/HBandSDK/iOS_Ble_SDK) | คำยืนยันสิทธิ์ และ Privacy Manifest ที่ยังไม่พบในชุดที่เผยแพร่ |
| โหมดตรวจสอบอุปกรณ์ | Core Bluetooth และ Android BLE ของระบบ | สิทธิ์บลูทูธจากผู้ใช้ |
| บริการมาตรฐานของ Bluetooth | `180D` ชีพจร, `180F` แบตเตอรี่, `180A` ข้อมูลเครื่อง | ต้องพบบน LOOP ในขั้น C |
| Apple Health | HealthKit | บัญชี Apple Developer |
| Android | Health Connect | แบบประกาศแอปสุขภาพของ Google Play |
| Strava | Strava API และ OAuth 2.0 | การอนุมัติจาก Strava รวมถึงคำตอบเรื่องแอปที่มี AI |
| คลาวด์ (ไม่บังคับ) | Supabase | ความยินยอมของผู้ใช้ |
| AI (ไม่บังคับ) | ยังไม่ตัดสิน เสนอทดสอบ Claude API ก่อน | ความยินยอมของผู้ใช้ และผลทดสอบภาษาไทย |

**เอกสารที่ต้องขอจากผู้ผลิต** มี 7 รายการ พร้อมร่างข้อความภาษาอังกฤษถึง Veepoo และภาษาไทยถึง MAJDOMO อยู่ใน DEVICE_INTEGRATION หัวข้อ 11

## 6. สถาปัตยกรรมที่แนะนำ

ข้อเสนอตอน Phase 1 ก่อนเปลี่ยนเป็น PWA

- **แอปเดียวสำหรับ iOS และ Android** เขียนด้วย React Native ส่วนที่คุยกับ LOOP เขียนด้วย Swift และ Kotlin
- **LOOP อยู่หลังตัวกลาง `DeviceAdapter`** จึงเปลี่ยน SDK หรือเพิ่มอุปกรณ์ยี่ห้ออื่นได้โดยไม่แก้ส่วนอื่น
- **ข้อมูลสุขภาพเก็บในมือถือแบบเข้ารหัส** ส่งขึ้นคลาวด์เฉพาะเมื่อผู้ใช้ยินยอม
- **ทุกค่ามีที่มา** หน้าจอบอกได้ว่ามาจากอุปกรณ์ แพลตฟอร์ม กรอกเอง หรือระบบคำนวณ
- **โค้ดคำนวณตัวเลข AI อธิบาย** AI จึงสร้างตัวเลขสุขภาพขึ้นเองไม่ได้

เหตุผลที่เลือกเทคโนโลยี ข้อจำกัด และสูตรคะแนนอยู่ใน SYSTEM_ARCHITECTURE

## 7. แผนพัฒนาและทดสอบ

- แผนมี 7 Phase เดินด้วยด่านที่ต้องผ่าน ไม่ใช่วันที่ (DEVELOPMENT_ROADMAP)
- การทดสอบกับ LOOP มี 12 ข้อ พร้อมเกณฑ์ผ่าน แล้วเทียบค่ากับ G Band อย่างน้อย 3 วัน (DEVICE_INTEGRATION หัวข้อ 9)
- ระหว่างรอ Veepoo ทำหน้าจอ ฐานข้อมูล Apple Health และ Health Connect ต่อได้
- ส่วนแปลงข้อมูลจาก LOOP จะยังไม่เริ่มเขียนจนกว่าจะผ่านด่าน 1–3

**สิ่งที่ต้องการจากคุณตอนนี้**

1. ผลตรวจเครื่องจากหัวข้อ 4
2. ส่งข้อความถึง Veepoo และ MAJDOMO
3. รุ่นมือถือที่มี และมี Mac หรือไม่
4. จะใช้คนเดียวหรือเปิดให้คนอื่นใช้

## ขอบเขตของการตรวจครั้งนี้

- **ไม่ได้ทดสอบ** การเชื่อมต่อบลูทูธ การ build แอป และบัญชี Apple, Strava หรือ Supabase จริง
- **อ่านผ่านผลค้นหาเท่านั้น** ร้านค้าและรีวิว, App Store, Google Play, strava.com, support.google.com, fda.gov และเว็บข่าวหรือเว็บกฎหมายไทย เพราะเครือข่ายที่ใช้ทำงานเปิดเว็บเหล่านี้ไม่ได้ ต้องเปิดหน้าจริงอีกครั้งก่อนใช้อ้างอิงทางกฎหมายหรือธุรกิจ
- **ไม่ได้อ่าน** รายการปัญหา (Issues) ใน GitHub ของ Veepoo
- **SDK ที่ตรวจ** Android ฉบับ 22 ธันวาคม 2026 และ iOS ฉบับ 18 ธันวาคม 2026 ลิงก์ในเอกสารชี้ไปที่ฉบับที่ตรวจ
