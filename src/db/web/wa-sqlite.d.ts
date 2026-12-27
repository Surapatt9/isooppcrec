// ชนิดของไฟล์ในแพ็กเกจที่ไม่มีประกาศมาให้ เฉพาะส่วนที่ใช้จริง
declare module '@journeyapps/wa-sqlite/src/examples/AccessHandlePoolVFS.js' {
  export class AccessHandlePoolVFS {
    constructor(name: string, module: unknown);
    name: string;
    jOpen(name: string | null, file: number, flags: number, outFlags: DataView): number;
    jClose(file: number): number;
    jRead(file: number, data: Uint8Array, offset: number): number;
    jWrite(file: number, data: Uint8Array, offset: number): number;
    jTruncate(file: number, size: number): number;
    jSync(file: number, flags: number): number;
    jFileSize(file: number, size: DataView): number;
    jAccess(name: string, flags: number, result: DataView): number;
    jDelete(name: string, syncDir: number): number;
    isReady(): Promise<boolean>;
    close(): Promise<void>;
  }
}

declare module '*.wasm' {
  const url: string;
  export default url;
}
