import CoreBluetooth
import Foundation

/// ฟังสิ่งที่เครื่องรอบตัวประกาศ: ชื่อ ความแรงสัญญาณ รหัสผู้ผลิต และรายการ service ไม่เชื่อมต่อกับเครื่องใด
/// สายรัดที่แอปอื่น เช่น G Band ต่ออยู่บนมือถือเครื่องนี้มักหยุดประกาศ จึงถามจาก iOS โดยตรงด้วย
final class LoopScanner {
  /// service ของตระกูล Veepoo ที่มาอยู่ใน DEVICE_INTEGRATION หัวข้อ 2 และช่องชีพจรมาตรฐาน
  private static let bands = ["F0080001-0451-4000-B000-000000000000", "F0020001-0451-4000-B000-000000000000", "180D"].map { CBUUID(string: $0) }

  private let access: BluetoothAccess
  private var deadline: DispatchWorkItem?
  private var lastSent: [UUID: Date] = [:]

  var onDevice: (([String: Any]) -> Void)?
  var onEnd: ((String) -> Void)?

  init(access: BluetoothAccess) {
    self.access = access
    access.onDiscover = { [weak self] peripheral, data, rssi in
      self?.discovered(peripheral, data, rssi)
    }
  }

  var isScanning: Bool { deadline != nil }

  func start(seconds: TimeInterval) throws {
    let central = try access.ready()
    if isScanning { stop("stopped") }
    lastSent = [:]
    central.retrieveConnectedPeripherals(withServices: Self.bands).forEach { peripheral in
      onDevice?(["id": peripheral.identifier.uuidString, "name": peripheral.name as Any, "serviceUuids": [String](), "connectedElsewhere": true])
    }
    central.scanForPeripherals(withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
    let end = DispatchWorkItem { [weak self] in self?.stop("finished") }
    deadline = end
    access.queue.asyncAfter(deadline: .now() + seconds, execute: end)
  }

  func stop(_ reason: String) {
    guard isScanning else { return }
    deadline?.cancel()
    deadline = nil
    (try? access.ready())?.stopScan()
    onEnd?(reason)
  }

  private func discovered(_ peripheral: CBPeripheral, _ data: [String: Any], _ rssi: Int) {
    // 127 คือระบบอ่านความแรงสัญญาณไม่ได้
    guard isScanning, rssi != 127 else { return }
    // เครื่องหนึ่งประกาศหลายครั้งต่อวินาที ส่งให้หน้าจอไม่เกินครึ่งวินาทีต่อครั้งก็พอ
    if let last = lastSent[peripheral.identifier], Date().timeIntervalSince(last) < 0.5 { return }
    lastSent[peripheral.identifier] = Date()

    var companyIds: [Int] = []
    if let maker = data[CBAdvertisementDataManufacturerDataKey] as? Data, maker.count >= 2 {
      // สองไบต์แรกคือรหัสผู้ผลิต เรียงไบต์ต่ำก่อน ส่วนที่เหลือมี MAC จึงไม่ส่งต่อ
      companyIds = [Int(maker[maker.startIndex]) | Int(maker[maker.startIndex + 1]) << 8]
    }
    let services = data[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID] ?? []
    onDevice?([
      "id": peripheral.identifier.uuidString,
      "name": (data[CBAdvertisementDataLocalNameKey] as? String ?? peripheral.name) as Any,
      "rssi": rssi,
      "companyIds": companyIds,
      "serviceUuids": services.map(\.uuidString),
    ])
  }
}
