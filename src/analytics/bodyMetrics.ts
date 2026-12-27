// ค่าที่คิดจากน้ำหนัก ส่วนสูง และไขมันที่กรอก คิดใหม่ทุกครั้งที่แสดง ไม่บันทึกเป็นระเบียน
export const bmi = (weightKg: number, heightCm: number): number => weightKg / (heightCm / 100) ** 2;
export const fatMass = (weightKg: number, bodyFatPercent: number): number => (weightKg * bodyFatPercent) / 100;
export const leanMass = (weightKg: number, bodyFatPercent: number): number => weightKg - fatMass(weightKg, bodyFatPercent);

/** เกณฑ์ BMI สำหรับคนเอเชียของ WHO ใช้คัดกรองเท่านั้น ไม่ใช่การวินิจฉัย */
export type BmiBand = 'under' | 'normal' | 'raised' | 'high';
export const BMI_EDGES = [18.5, 23, 27.5] as const;
export const bmiBand = (value: number): BmiBand =>
  value < BMI_EDGES[0] ? 'under' : value < BMI_EDGES[1] ? 'normal' : value < BMI_EDGES[2] ? 'raised' : 'high';
