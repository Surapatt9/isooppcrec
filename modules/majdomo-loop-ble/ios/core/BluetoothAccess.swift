import CoreBluetooth
import Foundation

/// สิทธิ์และสถานะบลูทูธ ถือ CBCentralManager ตัวเดียวของโหมดตรวจสอบ
/// iOS ถามสิทธิ์ตอนสร้าง CBCentralManager ครั้งแรก จึงสร้างเมื่อผู้ใช้กดค้นหา หรือเมื่อเคยอนุญาตแล้วเท่านั้น
final class BluetoothAccess: NSObject, CBCentralManagerDelegate {
  let queue = DispatchQueue(label: "app.isoop.bluetooth")
  private var central: CBCentralManager?
  private var waiting: [() -> Void] = []

  var onState: ((String) -> Void)?
  var onDiscover: ((CBPeripheral, [String: Any], Int) -> Void)?
  var onConnect: ((CBPeripheral) -> Void)?
  var onDisconnect: ((CBPeripheral, Error?) -> Void)?

  /// อ่านได้โดยไม่ทำให้ระบบถามสิทธิ์
  var permission: String {
    switch CBManager.authorization {
    case .allowedAlways: return "granted"
    // iOS ถามครั้งเดียว ถ้าเคยปฏิเสธต้องเปิดในการตั้งค่าของมือถือ
    case .denied, .restricted: return "blocked"
    case .notDetermined: return "undetermined"
    @unknown default: return "undetermined"
    }
  }

  var bluetooth: String {
    switch central?.state {
    case .poweredOn: return "on"
    case .poweredOff: return "off"
    case .unsupported: return "unsupported"
    default: return "unknown"
    }
  }

  var snapshot: [String: String] { ["permission": permission, "bluetooth": bluetooth] }

  /// เรียก done เมื่อผู้ใช้ตอบเรื่องสิทธิ์แล้วและรู้ว่าบลูทูธเปิดหรือปิด
  func start(_ done: @escaping () -> Void) {
    if central == nil {
      central = CBCentralManager(delegate: self, queue: queue, options: [CBCentralManagerOptionShowPowerAlertKey: false])
    }
    if isSettled { done() } else { waiting.append(done) }
  }

  /// ตัวจัดการบลูทูธที่พร้อมใช้ หรือสาเหตุที่ยังใช้ไม่ได้
  func ready() throws -> CBCentralManager {
    guard permission == "granted" else { throw LoopBleError.noPermission }
    guard let central else { throw LoopBleError.bluetoothOff }
    switch central.state {
    case .poweredOn: return central
    case .unsupported: throw LoopBleError.unsupported
    case .unauthorized: throw LoopBleError.noPermission
    default: throw LoopBleError.bluetoothOff
    }
  }

  private var isSettled: Bool {
    guard let central, CBManager.authorization != .notDetermined else { return false }
    return central.state != .unknown && central.state != .resetting
  }

  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    onState?(bluetooth)
    guard isSettled else { return }
    let ready = waiting
    waiting = []
    ready.forEach { $0() }
  }

  func centralManager(
    _ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber
  ) {
    onDiscover?(peripheral, advertisementData, RSSI.intValue)
  }

  func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
    onConnect?(peripheral)
  }

  func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
    onDisconnect?(peripheral, error)
  }

  func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
    onDisconnect?(peripheral, error)
  }
}
