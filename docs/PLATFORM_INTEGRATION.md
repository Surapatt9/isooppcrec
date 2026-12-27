# PLATFORM_INTEGRATION — Apple Health, Health Connect และ Strava

สถานะ: Phase 1 · 26 ธันวาคม 2026 · ตรวจจากเอกสารทางการและไลบรารีที่เผยแพร่ **ยังไม่ได้ทดสอบกับบัญชีหรือมือถือจริง**
การเชื่อมต่อ LOOP อยู่ใน DEVICE_INTEGRATION

## 1. สรุป

**ทุกอย่างในเอกสารนี้เกี่ยวกับ Apple Health และ Health Connect ใช้ได้เฉพาะแอป native** แอปตอนนี้เป็น PWA ซึ่งเข้าถึงทั้งสองไม่ได้ ทางเลือกอยู่ใน DEVELOPMENT_ROADMAP หัวข้อ 3 (Phase 4)

| แพลตฟอร์ม | บทบาทใน isoop | ทำได้หรือไม่ | ข้อจำกัดที่กระทบมากที่สุด |
|---|---|---|---|
| Apple Health (iOS) | นำเข้าและส่งออก | ทำได้ | เขียน ECG ไม่ได้ และแอปไม่รู้ว่าผู้ใช้ปฏิเสธสิทธิ์อ่าน |
| Health Connect (Android 9 ขึ้นไป) | นำเข้าและส่งออก | ทำได้ | อ่านย้อนหลังได้ 30 วันก่อนวันให้สิทธิ์ เว้นแต่ขอสิทธิ์เพิ่ม |
| Strava | **ส่งออกกิจกรรมเท่านั้น** | ทำได้บางส่วน | นโยบายห้ามใช้ข้อมูล Strava กับ AI และห้ามรวมกับข้อมูลจากแหล่งอื่น |

Apple Health มีเฉพาะบน iOS และ Health Connect มีเฉพาะบน Android แอปจึงแสดงเฉพาะแพลตฟอร์มที่ใช้ได้บนเครื่องนั้น

## 2. ชนิดข้อมูลที่อ่านและเขียนได้

| ข้อมูล | Apple Health: อ่าน | Apple Health: เขียน | Health Connect: อ่านและเขียน |
|---|---|---|---|
| ชีพจร | ได้ | ได้ | `HeartRate` |
| ชีพจรขณะพัก | ได้ | ได้ | `RestingHeartRate` |
| HRV | ได้ เฉพาะ **SDNN** | ได้ เฉพาะ **SDNN** | `HeartRateVariabilityRmssd` เฉพาะ **RMSSD** |
| ก้าว | ได้ | ได้ | `Steps` |
| Active Energy | ได้ | ได้ | `ActiveCaloriesBurned` |
| Basal Energy | ได้ | ได้ | ไม่มีชนิดที่ตรงกัน มี `TotalCaloriesBurned` และ `BasalMetabolicRate` |
| ระยะทาง | ได้ | ได้ | `Distance` |
| การนอนและระยะการนอน | ได้ | ได้ | `SleepSession` |
| ออกซิเจนในเลือด | ได้ | ได้ | `OxygenSaturation` |
| อัตราหายใจ | ได้ | ได้ | `RespiratoryRate` |
| อุณหภูมิร่างกาย | ได้ | ได้ | `BodyTemperature` |
| อุณหภูมิข้อมือขณะหลับ | ได้ | [**ไม่ได้**](https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/applesleepingwristtemperature) | [`SkinTemperature`](https://developer.android.com/health-and-fitness/health-connect/features/skin-temperature) มีเฉพาะบางเครื่อง |
| ความดัน | ได้ | ได้ | `BloodPressure` |
| น้ำตาลในเลือด | ได้ | ได้ | `BloodGlucose` |
| น้ำหนัก, ไขมันในร่างกาย | ได้ | ได้ | `Weight`, `BodyFat` |
| การออกกำลังกาย | ได้ | ได้ | `ExerciseSession` |
| ECG | ได้ | [**ไม่ได้**](https://developer.apple.com/documentation/healthkit/hkelectrocardiogramtype.md) | ไม่พบชนิดนี้ |
| คะแนนความเครียด | ไม่พบชนิดที่ตรงกัน | – | ไม่พบชนิดนี้ |

**ความแน่นอนของตาราง** ช่องที่มีลิงก์มาจากเอกสารทางการโดยตรง ช่อง "เขียน: ได้" อื่น ๆ มาจากรายการชนิดข้อมูลในไลบรารี `react-native-healthkit` 16.2.0 ซึ่งมีหนึ่งรายการขัดกับเอกสาร Apple (อุณหภูมิข้อมือ) ก่อนใช้จริงต้องทดสอบขอสิทธิ์เขียนทีละชนิดบน iPhone

## 3. สิ่งที่ isoop จะส่งออก

ส่งออกเฉพาะข้อมูลที่ผ่านทุกข้อ:

1. มาจาก LOOP โดยตรงหรือผู้ใช้กรอกเอง
2. ความสามารถนั้นมีสถานะ CONFIRMED เพราะ Apple [ห้ามเขียนข้อมูลที่ไม่ถูกต้องลง HealthKit](https://developer.apple.com/app-store/review/guidelines/) (ข้อ 5.1.3)
3. ผู้ใช้เปิดสิทธิ์เขียนชนิดนั้น

ไม่ส่งออก: ข้อมูลที่นำเข้ามา, คะแนนที่ระบบคำนวณ (Sleep, Recovery, Health Score), คะแนนความเครียดของผู้ผลิต, แคลอรีที่ยังไม่รู้ว่าเป็น Active หรือ Total และค่าความดันจาก LOOP

HRV ส่งไป Apple Health ได้เฉพาะ SDNN และไป Health Connect ได้เฉพาะ RMSSD โดยคำนวณจากช่วงห่างการเต้น (RR) ของ LOOP หลังทดสอบความละเอียดผ่านแล้ว ห้ามแปลงค่าหนึ่งเป็นอีกค่าหนึ่ง

## 4. Apple Health

- **สิทธิ์** ขอสิทธิ์อ่านและเขียนแยกกัน เมื่อผู้ใช้เปิดฟีเจอร์ที่ต้องใช้ ผู้ใช้เลือกทีละชนิดได้ในหน้าของ Apple
- **สิทธิ์อ่านที่ถูกปฏิเสธ** iOS [ไม่บอกแอป](https://developer.apple.com/documentation/healthkit/hkhealthstore/authorizationstatus%28for:%29) ผลที่ได้เหมือนไม่มีข้อมูล หน้าจอจึงต้องเขียนว่า "ไม่พบข้อมูล หรือยังไม่ได้อนุญาตให้อ่าน" พร้อมวิธีเปิดสิทธิ์ ห้ามเขียนว่า "ไม่มีข้อมูล"
- **ซิงก์เฉพาะส่วนที่เปลี่ยน** ใช้ `HKAnchoredObjectQuery` จำตำแหน่งล่าสุดต่อชนิดข้อมูล และรับรายการที่ถูกลบด้วย
- **ซิงก์เบื้องหลัง** ใช้ [`HKObserverQuery`](https://developer.apple.com/documentation/healthkit/hkobserverquery) ร่วมกับ background delivery iOS เป็นผู้กำหนดความถี่ และ[อ่านขณะล็อกเครื่องอาจไม่ได้](https://developer.apple.com/documentation/healthkit/protecting-user-privacy) จึงซิงก์ซ้ำทุกครั้งที่เปิดแอป
- **ยอดรวมก้าวและแคลอรี** ใช้ `HKStatisticsQuery` ซึ่ง[รวมข้อมูล iPhone และ Apple Watch โดยไม่นับซ้ำ](https://developer.apple.com/videos/play/wwdc2020/10664/) ห้ามบวกตัวอย่างดิบเอง
- **เขียน** ใส่ [`HKMetadataKeySyncIdentifier`](https://developer.apple.com/documentation/healthkit/hkmetadatakeysyncidentifier) และเลขเวอร์ชันทุกครั้ง การส่งซ้ำจึงแทนที่ของเดิม
- **ส่งต่อให้ AI ภายนอก: ปิดไว้ก่อน** [สัญญานักพัฒนา Apple ข้อ 3.3.3(H)](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/) ยอมให้ส่งข้อมูลจาก HealthKit ต่อเมื่อผู้ใช้ยินยอม และเฉพาะเพื่อให้ผู้รับให้บริการด้านสุขภาพหรือฟิตเนส ยังไม่ชัดว่าบริการ AI เข้าเงื่อนไขหรือไม่ ระหว่างนี้วิเคราะห์ด้วยสถิติในเครื่องได้ตามปกติ

## 5. Health Connect

- **เวอร์ชัน** ใช้ได้ตั้งแต่ [Android 9](https://developer.android.com/health-and-fitness/health-connect/architecture) Android 14 ขึ้นไปมีในระบบ รุ่นก่อนหน้าต้องติดตั้งแอป Health Connect
- **ย้อนหลัง** อ่านได้ 30 วันก่อนวันให้สิทธิ์ นานกว่านั้นต้องขอ [`READ_HEALTH_DATA_HISTORY`](https://developer.android.com/health-and-fitness/health-connect/read-data)
- **ซิงก์เบื้องหลัง** ต้องขอสิทธิ์ `READ_HEALTH_DATA_IN_BACKGROUND` แยก
- **ซิงก์เฉพาะส่วนที่เปลี่ยน** ใช้ changes token ซึ่ง[หมดอายุเมื่อไม่ใช้นาน 30 วัน](https://developer.android.com/health-and-fitness/health-connect/sync-data) เมื่อหมดอายุให้อ่านใหม่ 30 วันแล้วกันซ้ำด้วยรหัสระเบียน
- **เขียน** ใส่ [`clientRecordId` และ `clientRecordVersion`](https://developer.android.com/health-and-fitness/health-connect/write-data) เวอร์ชันสูงกว่าจะแทนที่ของเดิม
- **ขึ้น Google Play** ต้องกรอก[แบบประกาศแอปสุขภาพ](https://support.google.com/googleplay/android-developer/answer/14738291) และมีนโยบายความเป็นส่วนตัวที่ระบุทุกชนิดข้อมูล
- **ส่งต่อให้ AI ภายนอก: ปิดไว้ก่อน** นโยบาย Google Play [กำหนดให้ขอความยินยอมชัดแจ้งก่อนส่งข้อมูลให้บุคคลที่สาม](https://support.google.com/googleplay/android-developer/answer/16558241) อ่านผ่านผลค้นหาเท่านั้น ต้องอ่านฉบับเต็มก่อนเปิด

## 6. Strava

**นโยบายขัดกับ Master Prompt สามข้อ** ตาม [API Policy](https://www.strava.com/legal/api_policy) ปัจจุบัน

| Master Prompt ขอ | นโยบาย Strava | แนวทาง |
|---|---|---|
| AI วิเคราะห์ข้อมูลหลายแพลตฟอร์มร่วมกัน | ข้อ 5.3 ห้ามใช้ข้อมูล Strava ในการทำงานของแอป AI รวมถึงการใส่ในบริบทของโมเดลและข้อมูลที่สรุปแล้ว | ตัด Strava ออกจาก AI ทั้งหมด |
| รวมทุกแหล่งใน Central Health Data Engine | ข้อ 5.4 ห้ามรวมข้อมูล Strava กับข้อมูลลูกค้าอื่น รวมถึงข้อมูลที่คำนวณต่อ | ไม่เก็บลงตารางสุขภาพ |
| เก็บประวัติระยะยาว | ข้อ 6.2 เก็บแคชได้ไม่เกิน 7 วัน และข้อ 5.5 ห้ามเก็บในดัชนีถาวร | ใช้ตารางแคชแยก ลบอัตโนมัติ |

ผลคือ Strava เป็นปลายทางรับกิจกรรมจาก isoop ส่วนหน้า "กิจกรรมใน Strava" ทำได้แบบดูอย่างเดียว แยกจากกราฟสุขภาพ และเก็บไม่เกิน 7 วัน ถ้าต้องการมากกว่านี้ต้องขออนุญาตจาก Strava เป็นลายลักษณ์อักษร

**ผู้ใช้ไม่เสียข้อมูล** กิจกรรมที่บันทึกใน isoop, Apple Health หรือ Health Connect ยังวิเคราะห์ได้ตามกฎของแหล่งนั้น

**ที่มาของข้อความนโยบาย** อ่านผ่านผลค้นหาจากหน้าทางการและกระทู้ของ Strava เพราะเครือข่ายที่ใช้ทำงานเปิด strava.com โดยตรงไม่ได้ ต้องอ่านฉบับเต็มก่อนเริ่มเขียนส่วนนี้

**ขั้นตอนส่งออก**
1. เชื่อมบัญชีด้วย OAuth 2.0 ขอสิทธิ์ `activity:write` รหัสลับและ token อยู่ฝั่งเซิร์ฟเวอร์เท่านั้น ฟีเจอร์นี้จึงต้องเข้าสู่ระบบ
2. [Access token มีอายุประมาณ 6 ชั่วโมง](https://developers.strava.com/docs/authentication/) เซิร์ฟเวอร์ต่ออายุให้ และต้องเก็บ refresh token ตัวใหม่ทุกครั้ง
3. สร้างไฟล์ FIT, TCX หรือ GPX แล้ว[อัปโหลด](https://developers.strava.com/docs/uploads/)พร้อม `external_id`
4. ตรวจสถานะจนเสร็จ ถ้า Strava ตอบว่าซ้ำให้แสดง "มีกิจกรรมนี้อยู่แล้ว" ไม่ใช่ข้อผิดพลาด
5. ยกเลิกการเชื่อมต่อด้วย `POST /oauth/revoke` ซึ่งจะเป็นช่องทางเดียวตั้งแต่ 1 มิถุนายน 2027 แล้วลบ token และแคช

**ยัง UNKNOWN สองเรื่อง**
- Strava จะอนุมัติแอปที่มี AI หรือไม่ แม้ AI ไม่แตะข้อมูล Strava ให้ถาม Strava ก่อนเริ่มเขียนส่วนนี้ พร้อมอธิบายว่าแยกข้อมูลอย่างไร
- จำนวนผู้ใช้ที่เชื่อมได้และค่าใช้จ่าย ซึ่งขึ้นกับระดับบัญชีนักพัฒนา ตรวจได้ที่หน้า My API Application ในบัญชี Strava ของคุณ

## 7. กันซิงก์วนซ้ำ

| เส้นทาง | วิธีกัน |
|---|---|
| isoop → Apple Health หรือ Health Connect → isoop | ข้ามทุกระเบียนที่แหล่งที่มาคือแอปของเรา และตรวจ `export_links` ซ้ำอีกชั้น |
| LOOP → G Band → Apple Health → isoop | ถือว่ามาจากเครื่องเดียวกัน ใช้ข้อมูลตรงจาก LOOP ก่อน และไม่นำมาบวกกัน |
| isoop → Strava → Apple Health → isoop | ข้าม workout ที่แอป Strava เป็นผู้เขียน เพราะ [Strava ส่งกิจกรรมเข้า Apple Health ได้](https://support.strava.com/en-us/articles/15402024-apple-health-and-strava) |
| Apple Health → isoop → แพลตฟอร์มอื่น | ไม่ส่งออกข้อมูลที่นำเข้ามา |

ทุกระเบียนที่ส่งออกใช้รหัสรูปแบบเดียว `isoop:{รหัสระเบียน}` กับเลขเวอร์ชัน

## 8. หน้า Connected Platforms

**ความหมายของสถานะ**

| สถานะ | ใช้เมื่อ |
|---|---|
| เชื่อมต่อแล้ว | อ่านหรือเขียนสำเร็จจริงอย่างน้อยหนึ่งครั้ง |
| ต้องตรวจสิทธิ์ | ขอสิทธิ์แล้วแต่ยังไม่เคยได้ข้อมูล หรือขาดสิทธิ์บางชนิด |
| หมดอายุ | token ใช้ไม่ได้และต่ออายุไม่สำเร็จ |
| ไม่ได้เชื่อมต่อ | ยังไม่เคยเชื่อม หรือผู้ใช้ยกเลิก |
| ผิดพลาด | ซิงก์ล่าสุดล้มเหลว พร้อมเหตุผลและปุ่มลองใหม่ |

**ทุกปุ่มทำงานจริง**

| ปุ่ม | Apple Health | Health Connect | Strava |
|---|---|---|---|
| เชื่อมต่อ | เปิดหน้าขอสิทธิ์ของ iOS | เปิดหน้าขอสิทธิ์ของ Android | เปิดหน้าอนุญาตของ Strava |
| ยกเลิกการเชื่อมต่อ | หยุดซิงก์ และบอกวิธีปิดสิทธิ์ในแอป Health เพราะแอปถอนสิทธิ์เองไม่ได้ | ถอนสิทธิ์ทั้งหมดจากในแอป มีผลครบเมื่อเปิดแอปใหม่ | ยกเลิก token ที่ Strava แล้วลบแคช |
| จัดการสิทธิ์ | ขอสิทธิ์ชนิดที่ยังไม่เคยขอ และบอกทางไปหน้าตั้งค่า | เปิดหน้า Health Connect | เชื่อมใหม่เพื่อเลือกสิทธิ์ |
| ซิงค์ข้อมูล | อ่านส่วนที่เปลี่ยน แล้วส่งรายการที่ค้าง | เหมือนกัน | ส่งกิจกรรมที่ค้าง |

เมื่อยกเลิกการเชื่อมต่อ แอปถามผู้ใช้ว่าจะเก็บหรือลบข้อมูลที่นำเข้ามาแล้ว

## 9. การทดสอบกับบัญชีจริง (Phase 4)

1. ปฏิเสธสิทธิ์อ่านหนึ่งชนิด หน้าจอต้องไม่แสดงค่า 0
2. เขียนระเบียนเดิม 3 ครั้ง ปลายทางต้องมีหนึ่งรายการ
3. ส่งออกแล้วนำเข้ากลับ จำนวนระเบียนใน isoop ต้องไม่เพิ่ม
4. ลบระเบียนที่ Apple Health แล้วซิงก์ ระเบียนที่นำเข้าต้องหายตาม
5. ยอดก้าวรายวันตรงกับแอป Health และ Health Connect
6. ปล่อย Health Connect ไว้จน token หมดอายุ (จำลองด้วยการลบ token) แล้วซิงก์ได้โดยไม่มีข้อมูลซ้ำ
7. ส่งกิจกรรมเดิมไป Strava สองครั้ง ต้องได้หนึ่งรายการ
8. ยกเลิกสิทธิ์จากฝั่ง Strava แอปต้องเปลี่ยนสถานะและลบแคช
