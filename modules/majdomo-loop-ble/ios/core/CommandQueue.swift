import Foundation

/// รหัสข้อผิดพลาดที่ส่งให้ TypeScript ต้องตรงกับ BleErrorCode ใน MajdomoLoopBle.types.ts
enum LoopBleError: String, Error {
  case bluetoothOff = "BLUETOOTH_OFF"
  case unsupported = "BLUETOOTH_UNSUPPORTED"
  case noPermission = "NO_PERMISSION"
  case busy = "BUSY"
  case unknownDevice = "UNKNOWN_DEVICE"
  case connectionFailed = "CONNECTION_FAILED"
  case connectionLost = "CONNECTION_LOST"
  case notConnected = "NOT_CONNECTED"
  case timeout = "TIMEOUT"
  case readNotAllowed = "READ_NOT_ALLOWED"
  case readFailed = "READ_FAILED"
  case cancelled = "CANCELLED"
}

/// คิวเดียวของทุกคำสั่งถึงสายรัด ทำทีละคำสั่ง มีเวลาหมดอายุ และเปิดได้ครั้งละหนึ่งโหมด
/// ทุกฟังก์ชันต้องเรียกบน queue ของบลูทูธเท่านั้น
final class CommandQueue {
  enum Mode { case inspect, sdk }

  private final class Command {
    let key: String
    let seconds: TimeInterval
    let start: () -> Void
    let finish: (Result<Any, LoopBleError>) -> Void
    var deadline: DispatchWorkItem?

    init(key: String, seconds: TimeInterval, start: @escaping () -> Void, finish: @escaping (Result<Any, LoopBleError>) -> Void) {
      self.key = key
      self.seconds = seconds
      self.start = start
      self.finish = finish
    }
  }

  private let queue: DispatchQueue
  private var mode: Mode?
  private var running: Command?
  private var waiting: [Command] = []

  init(queue: DispatchQueue) {
    self.queue = queue
  }

  func open(_ wanted: Mode) throws {
    guard mode == nil || mode == wanted else { throw LoopBleError.busy }
    mode = wanted
  }

  /// ปิดโหมดและแจ้งคำสั่งที่ค้างอยู่ทั้งหมดว่าไม่สำเร็จ
  func close(_ current: Mode, reason: LoopBleError) {
    guard mode == current else { return }
    let unfinished = [running].compactMap { $0 } + waiting
    running?.deadline?.cancel()
    running = nil
    waiting = []
    mode = nil
    unfinished.forEach { $0.finish(.failure(reason)) }
  }

  func add(
    _ key: String, seconds: TimeInterval, start: @escaping () -> Void,
    finish: @escaping (Result<Any, LoopBleError>) -> Void
  ) {
    guard mode != nil else { return finish(.failure(.notConnected)) }
    waiting.append(Command(key: key, seconds: seconds, start: start, finish: finish))
    runNext()
  }

  /// รับผลของคำสั่งที่กำลังทำ ผลที่มาช้าของคำสั่งก่อนหน้าจะมี key ไม่ตรงและถูกทิ้ง
  func complete(_ key: String, _ result: Result<Any, LoopBleError>) {
    guard let command = running, command.key == key else { return }
    command.deadline?.cancel()
    running = nil
    command.finish(result)
    runNext()
  }

  private func runNext() {
    guard running == nil, !waiting.isEmpty else { return }
    let command = waiting.removeFirst()
    running = command
    let deadline = DispatchWorkItem { [weak self] in
      self?.complete(command.key, .failure(.timeout))
    }
    command.deadline = deadline
    queue.asyncAfter(deadline: .now() + command.seconds, execute: deadline)
    command.start()
  }
}
