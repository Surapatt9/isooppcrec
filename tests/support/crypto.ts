// ตัวแทน expo-crypto: ใช้ความสามารถเดียวกันของ Node
import crypto from 'crypto';

export const getRandomBytes = (n: number) => new Uint8Array(crypto.randomBytes(n));
export const getRandomBytesAsync = async (n: number) => getRandomBytes(n);
export const randomUUID = () => crypto.randomUUID();
export const getRandomValues = <T extends Uint8Array>(target: T) => (crypto.randomFillSync(target), target);
export const CryptoDigestAlgorithm = { SHA256: 'SHA-256' } as const;
export const digest = async (_: string, data: Uint8Array) => new Uint8Array(crypto.createHash('sha256').update(data).digest()).buffer;
export const digestStringAsync = async (_: string, data: string) => crypto.createHash('sha256').update(data).digest('hex');

const bytes = (x: string | Uint8Array | ArrayBuffer) => (typeof x === 'string' ? Buffer.from(x, 'base64') : Buffer.from(x as Uint8Array));

export class AESEncryptionKey {
  private constructor(readonly raw: Buffer) {}
  static async import(input: string | Uint8Array, encoding?: 'hex' | 'base64') {
    return new AESEncryptionKey(typeof input === 'string' ? Buffer.from(input, encoding ?? 'base64') : Buffer.from(input));
  }
}

export class AESSealedData {
  private constructor(private readonly data: Buffer) {}
  static fromCombined(combined: string | Uint8Array | ArrayBuffer) {
    return new AESSealedData(bytes(combined));
  }
  async combined() {
    return new Uint8Array(this.data);
  }
  get parts() {
    return { iv: this.data.subarray(0, 12), text: this.data.subarray(12, -16), tag: this.data.subarray(-16) };
  }
}

export async function aesEncryptAsync(plain: string | Uint8Array, key: AESEncryptionKey, options: { additionalData?: Uint8Array } = {}) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key.raw, iv);
  if (options.additionalData) cipher.setAAD(options.additionalData);
  const text = Buffer.concat([cipher.update(bytes(plain)), cipher.final()]);
  return AESSealedData.fromCombined(Buffer.concat([iv, text, cipher.getAuthTag()]));
}

export async function aesDecryptAsync(sealed: AESSealedData, key: AESEncryptionKey, options: { additionalData?: Uint8Array } = {}) {
  const { iv, text, tag } = sealed.parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key.raw, iv);
  if (options.additionalData) decipher.setAAD(options.additionalData);
  decipher.setAuthTag(tag);
  return new Uint8Array(Buffer.concat([decipher.update(text), decipher.final()]));
}
