import CoreBluetooth
import Foundation

/// อ่านรายการ service, characteristic, คุณสมบัติ และค่าที่เปิดให้อ่าน
/// ไฟล์นี้ต้องไม่มีคำสั่งเขียน และไม่สมัครรับ Notify (scripts/check-read-only.mjs ตรวจให้) เรื่องของช่องชีพจรส่งต่อให้ HeartRateChannel
final class GattExplorer: NSObject, CBPeripheralDelegate {
  private let commands: CommandQueue
  private let heart: HeartRateChannel
  private var remaining = 0

  init(commands: CommandQueue, heart: HeartRateChannel) {
    self.commands = commands
    self.heart = heart
  }

  func explore(_ peripheral: CBPeripheral, seconds: TimeInterval, done: @escaping (Result<Any, LoopBleError>) -> Void) {
    peripheral.delegate = self
    commands.add("explore", seconds: seconds, start: { peripheral.discoverServices(nil) }, finish: done)
  }

  func read(
    _ peripheral: CBPeripheral, service: String, characteristic: String, seconds: TimeInterval,
    done: @escaping (Result<Any, LoopBleError>) -> Void
  ) {
    let found = peripheral.services?.first { $0.uuid == CBUUID(string: service) }?
      .characteristics?.first { $0.uuid == CBUUID(string: characteristic) }
    guard let found, found.properties.contains(.read) else { return done(.failure(.readNotAllowed)) }
    peripheral.delegate = self
    commands.add(key(found), seconds: seconds, start: { peripheral.readValue(for: found) }, finish: done)
  }

  func readRssi(_ peripheral: CBPeripheral, seconds: TimeInterval, done: @escaping (Result<Any, LoopBleError>) -> Void) {
    peripheral.delegate = self
    commands.add("rssi", seconds: seconds, start: { peripheral.readRSSI() }, finish: done)
  }

  private func key(_ c: CBCharacteristic) -> String { "read:\(c.service?.uuid.uuidString ?? "")/\(c.uuid.uuidString)" }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
    let services = peripheral.services ?? []
    guard error == nil else { return commands.complete("explore", .failure(.readFailed)) }
    remaining = services.count
    if services.isEmpty { return finishExploring(peripheral) }
    services.forEach { peripheral.discoverCharacteristics(nil, for: $0) }
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
    remaining -= 1
    if remaining == 0 { finishExploring(peripheral) }
  }

  func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
    if heart.received(characteristic, error) { return }
    if error == nil, let value = characteristic.value {
      commands.complete(key(characteristic), .success(value.base64EncodedString()))
    } else {
      commands.complete(key(characteristic), .failure(.readFailed))
    }
  }

  func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: Error?) {
    heart.switched(characteristic, error)
  }

  func peripheral(_ peripheral: CBPeripheral, didReadRSSI RSSI: NSNumber, error: Error?) {
    commands.complete("rssi", error == nil ? .success(RSSI.intValue) : .failure(.readFailed))
  }

  private func finishExploring(_ peripheral: CBPeripheral) {
    let services: [[String: Any]] = (peripheral.services ?? []).map { service in
      [
        "uuid": service.uuid.uuidString,
        "characteristics": (service.characteristics ?? []).map { c in
          ["uuid": c.uuid.uuidString, "properties": Self.names(c.properties)] as [String: Any]
        },
      ]
    }
    commands.complete("explore", .success(services))
  }

  private static func names(_ properties: CBCharacteristicProperties) -> [String] {
    let known: [(CBCharacteristicProperties, String)] = [
      (.read, "read"), (.write, "write"), (.writeWithoutResponse, "writeWithoutResponse"),
      (.notify, "notify"), (.indicate, "indicate"), (.broadcast, "broadcast"),
    ]
    let names = known.filter { properties.contains($0.0) }.map(\.1)
    let rest = properties.subtracting(known.reduce(into: []) { $0.formUnion($1.0) })
    return rest.isEmpty ? names : names + ["other"]
  }
}
