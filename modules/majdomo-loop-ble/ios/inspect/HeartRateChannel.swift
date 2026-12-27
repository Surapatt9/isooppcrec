import CoreBluetooth
import Foundation

/// ชีพจรสดจากช่องมาตรฐานของ Bluetooth SIG เป็นไฟล์เดียวของ iOS ที่ขอให้สายรัดส่งค่าต่อเนื่อง
/// การขอคือการเปิดสวิตช์แจ้งค่าของช่องนี้บนสายรัด ทำเมื่อผู้ใช้กดวัดเท่านั้น (scripts/check-read-only.mjs ตรวจให้)
final class HeartRateChannel {
  private static let service = CBUUID(string: "180D")
  private static let measurement = CBUUID(string: "2A37")
  private static let command = "heart"

  private let commands: CommandQueue
  private var channel: CBCharacteristic?

  /// ค่าดิบเป็น base64 ส่วนที่ถอดค่าคือ src/devices/heartRate.ts
  var onValue: ((String) -> Void)?

  init(commands: CommandQueue) {
    self.commands = commands
  }

  func start(_ peripheral: CBPeripheral, seconds: TimeInterval, done: @escaping (Result<Any, LoopBleError>) -> Void) {
    let found = peripheral.services?.first { $0.uuid == Self.service }?
      .characteristics?.first { $0.uuid == Self.measurement }
    guard let found, found.properties.contains(.notify) else { return done(.failure(.readNotAllowed)) }
    channel = found
    commands.add(Self.command, seconds: seconds, start: { peripheral.setNotifyValue(true, for: found) }, finish: { result in
      // หมดเวลาแล้วแต่สายรัดอาจเพิ่งตอบ ต้องเลิกรับค่า ไม่ปล่อยค้างไว้
      if case .failure = result { self.stop(peripheral) }
      done(result)
    })
  }

  func stop(_ peripheral: CBPeripheral?) {
    guard let channel else { return }
    self.channel = nil
    if let peripheral, peripheral.state == .connected { peripheral.setNotifyValue(false, for: channel) }
    // ผู้ใช้หยุดก่อนสายรัดตอบ คำสั่งที่ค้างต้องไม่ขวางคิว
    commands.complete(Self.command, .failure(.cancelled))
  }

  /// สายรัดหลุดหรือถูกยกเลิก ไม่มีเครื่องให้สั่งหยุดแล้ว
  func forget() {
    channel = nil
  }

  func switched(_ characteristic: CBCharacteristic, _ error: Error?) {
    guard characteristic.uuid == Self.measurement, channel != nil else { return }
    commands.complete(Self.command, error == nil && characteristic.isNotifying ? .success(true) : .failure(.readFailed))
  }

  /// คืน true เมื่อเป็นค่าของช่องนี้ ค่าที่มาหลังหยุดแล้วถูกทิ้ง
  func received(_ characteristic: CBCharacteristic, _ error: Error?) -> Bool {
    guard characteristic.uuid == Self.measurement else { return false }
    if channel != nil, error == nil, let value = characteristic.value { onValue?(value.base64EncodedString()) }
    return true
  }
}
