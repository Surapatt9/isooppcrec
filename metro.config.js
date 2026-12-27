// ตัวรวมไฟล์ของ Expo ค่าที่เพิ่มมีไว้สำหรับชุดเว็บเท่านั้น
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// SQLite ของชุดเว็บเป็นไฟล์ WebAssembly
config.resolver.assetExts.push('wasm');

module.exports = config;
