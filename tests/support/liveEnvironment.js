// สภาพแวดล้อมสำหรับทดสอบกับเซิร์ฟเวอร์จริง ใช้ fetch ของ Node เพราะ fetch ของ Expo ต้องมีโค้ดเนทีฟ
const Base = require(require('jest-expo/jest-preset').testEnvironment);

module.exports = class LiveEnvironment extends (Base.default ?? Base) {
  async setup() {
    await super.setup();
    this.global.nodeWeb = { fetch, Headers, Request, Response, FormData, Blob };
  }
};
