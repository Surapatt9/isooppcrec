import CoreBluetooth
import Foundation

/// เชื่อมหนึ่งเครื่องเพื่อตรวจสอบ ยกเลิก และหยุดเองเมื่อหมดเวลา
final class LoopConnector {
  private let access: BluetoothAccess
  private(set) var peripheral: CBPeripheral?
  private(set) var isConnected = false
  var isBusy: Bool { connecting != nil || isConnected }

  private var deadline: DispatchWorkItem?
  private var connecting: ((LoopBleError?, Int?) -> Void)?
  private var disconnecting: [() -> Void] = []

  /// หลุดเองหลังเชื่อมสำเร็จแล้ว ไม่ใช่การยกเลิกจากผู้ใช้
  var onLost: ((Int?) -> Void)?

  init(access: BluetoothAccess) {
    self.access = access
    access.onConnect = { [weak self] in self?.connected($0) }
    access.onDisconnect = { [weak self] in self?.disconnected($0, $1) }
  }

  func connect(id: String, seconds: TimeInterval, done: @escaping (LoopBleError?, Int?) -> Void) {
    guard !isBusy else { return done(.busy, nil) }
    let central: CBCentralManager
    do { central = try access.ready() } catch { return done(error as? LoopBleError ?? .bluetoothOff, nil) }
    guard let uuid = UUID(uuidString: id), let found = central.retrievePeripherals(withIdentifiers: [uuid]).first else {
      return done(.unknownDevice, nil)
    }
    peripheral = found
    connecting = done
    // iOS ไม่มีเวลาหมดอายุของการเชื่อม จึงต้องยกเลิกเอง
    let end = DispatchWorkItem { [weak self] in
      guard let self, self.connecting != nil else { return }
      central.cancelPeripheralConnection(found)
      self.finishConnecting(.timeout, nil)
    }
    deadline = end
    access.queue.asyncAfter(deadline: .now() + seconds, execute: end)
    central.connect(found, options: nil)
  }

  func disconnect(_ done: @escaping () -> Void) {
    guard let peripheral else { return done() }
    guard let central = try? access.ready() else {
      forget()
      return done()
    }
    central.cancelPeripheralConnection(peripheral)
    if connecting != nil {
      finishConnecting(.cancelled, nil)
      return done()
    }
    isConnected = false
    disconnecting.append(done)
    // ถ้าระบบไม่ตอบกลับ ถือว่าตัดแล้ว เพื่อไม่ให้หน้าจอค้าง
    access.queue.asyncAfter(deadline: .now() + 3) { [weak self] in self?.finishDisconnecting() }
  }

  /// บลูทูธถูกปิด iOS ไม่แจ้งการหลุดทีละเครื่องในกรณีนี้
  func bluetoothWentOff() {
    if connecting != nil { return finishConnecting(.bluetoothOff, nil) }
    guard isConnected else { return }
    forget()
    onLost?(nil)
  }

  private func connected(_ connected: CBPeripheral) {
    guard connected.identifier == peripheral?.identifier, connecting != nil else { return }
    isConnected = true
    finishConnecting(nil, nil)
  }

  private func disconnected(_ gone: CBPeripheral, _ error: Error?) {
    guard gone.identifier == peripheral?.identifier else { return }
    let code = (error as NSError?)?.code
    if connecting != nil { return finishConnecting(.connectionFailed, code) }
    if !disconnecting.isEmpty { return finishDisconnecting() }
    guard isConnected else { return }
    forget()
    onLost?(code)
  }

  private func finishConnecting(_ error: LoopBleError?, _ code: Int?) {
    deadline?.cancel()
    deadline = nil
    let done = connecting
    connecting = nil
    if error != nil { forget() }
    done?(error, code)
  }

  private func finishDisconnecting() {
    guard !disconnecting.isEmpty else { return }
    let done = disconnecting
    disconnecting = []
    forget()
    done.forEach { $0() }
  }

  private func forget() {
    isConnected = false
    peripheral = nil
  }
}
