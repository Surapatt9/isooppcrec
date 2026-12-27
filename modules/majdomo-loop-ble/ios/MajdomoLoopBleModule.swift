import CoreBluetooth
import ExpoModulesCore

/// รับคำสั่งจาก TypeScript และส่งเหตุการณ์กลับ ทุกงานทำบน queue เดียวของบลูทูธ
public final class MajdomoLoopBleModule: Module {
  private let access = BluetoothAccess()
  private lazy var commands = CommandQueue(queue: access.queue)
  private lazy var timer = ReconnectTimer(queue: access.queue)
  private lazy var scanner = LoopScanner(access: access)
  private lazy var connector = LoopConnector(access: access)
  private lazy var heart = HeartRateChannel(commands: commands)
  private lazy var explorer = GattExplorer(commands: commands, heart: heart)

  public func definition() -> ModuleDefinition {
    Name("MajdomoLoopBluetoothEngine")
    Events("onBluetooth", "onDevice", "onScanEnd", "onLink", "onHeartRate")

    OnCreate { self.connectEvents() }

    OnDestroy {
      self.access.queue.async {
        self.timer.stop()
        self.scanner.stop("stopped")
        self.heart.stop(self.connector.peripheral)
        self.commands.close(.inspect, reason: .cancelled)
        self.connector.disconnect {}
      }
    }

    AsyncFunction("getAccess") { (promise: Promise) in
      self.access.queue.async {
        // เคยอนุญาตแล้ว การเปิดตัวจัดการบลูทูธจะไม่ทำให้ระบบถามซ้ำ
        if self.access.permission == "granted" {
          self.access.start { promise.resolve(self.access.snapshot) }
        } else {
          promise.resolve(self.access.snapshot)
        }
      }
    }

    AsyncFunction("requestAccess") { (promise: Promise) in
      self.access.queue.async {
        self.access.start { promise.resolve(self.access.snapshot) }
      }
    }

    AsyncFunction("startScan") { (seconds: Double, promise: Promise) in
      self.access.queue.async {
        do {
          try self.scanner.start(seconds: seconds)
          promise.resolve(nil)
        } catch {
          self.reject(promise, error)
        }
      }
    }

    AsyncFunction("stopScan") { (promise: Promise) in
      self.access.queue.async {
        self.scanner.stop("stopped")
        promise.resolve(nil)
      }
    }

    AsyncFunction("connect") { (id: String, seconds: Double, promise: Promise) in
      self.access.queue.async {
        self.timer.stop()
        self.connect(id, seconds) { error in
          if let error { self.reject(promise, error) } else { promise.resolve(nil) }
        }
      }
    }

    AsyncFunction("reconnect") { (id: String, delays: [Int], seconds: Double, promise: Promise) in
      self.access.queue.async {
        self.timer.start(delays: delays) { self.connect(id, seconds) { _ in } }
        promise.resolve(nil)
      }
    }

    AsyncFunction("stopReconnect") { (promise: Promise) in
      self.access.queue.async {
        self.timer.stop()
        promise.resolve(nil)
      }
    }

    AsyncFunction("disconnect") { (promise: Promise) in
      self.access.queue.async {
        self.timer.stop()
        self.heart.stop(self.connector.peripheral)
        self.commands.close(.inspect, reason: .cancelled)
        self.connector.disconnect {
          self.sendEvent("onLink", ["state": "disconnected"])
          promise.resolve(nil)
        }
      }
    }

    AsyncFunction("explore") { (seconds: Double, promise: Promise) in
      self.withPeripheral(promise) { self.explorer.explore($0, seconds: seconds, done: $1) }
    }

    AsyncFunction("read") { (service: String, characteristic: String, seconds: Double, promise: Promise) in
      self.withPeripheral(promise) {
        self.explorer.read($0, service: service, characteristic: characteristic, seconds: seconds, done: $1)
      }
    }

    AsyncFunction("readRssi") { (seconds: Double, promise: Promise) in
      self.withPeripheral(promise) { self.explorer.readRssi($0, seconds: seconds, done: $1) }
    }

    AsyncFunction("startHeartRate") { (seconds: Double, promise: Promise) in
      self.withPeripheral(promise) { self.heart.start($0, seconds: seconds, done: $1) }
    }

    AsyncFunction("stopHeartRate") { (promise: Promise) in
      self.access.queue.async {
        self.heart.stop(self.connector.peripheral)
        promise.resolve(nil)
      }
    }
  }

  private func connectEvents() {
    scanner.onDevice = { [weak self] in self?.sendEvent("onDevice", $0) }
    scanner.onEnd = { [weak self] in self?.sendEvent("onScanEnd", ["reason": $0]) }
    heart.onValue = { [weak self] in self?.sendEvent("onHeartRate", ["value": $0]) }
    timer.onTick = { [weak self] round, rounds, left in
      self?.sendEvent("onLink", ["state": "waiting", "round": round, "rounds": rounds, "secondsLeft": left])
    }
    access.onState = { [weak self] state in
      guard let self else { return }
      self.sendEvent("onBluetooth", ["bluetooth": state])
      guard state != "on" else { return }
      self.scanner.stop("BLUETOOTH_OFF")
      self.heart.forget()
      self.connector.bluetoothWentOff()
    }
    connector.onLost = { [weak self] code in
      guard let self else { return }
      self.heart.forget()
      self.commands.close(.inspect, reason: .connectionLost)
      self.sendLink("disconnected", reason: self.access.bluetooth == "on" ? .connectionLost : .bluetoothOff, code: code)
    }
  }

  private func connect(_ id: String, _ seconds: Double, _ done: @escaping (LoopBleError?) -> Void) {
    guard !connector.isBusy, (try? commands.open(.inspect)) != nil else { return done(.busy) }
    scanner.stop("stopped")
    sendLink("connecting")
    connector.connect(id: id, seconds: seconds) { [weak self] error, code in
      guard let self else { return }
      if let error {
        self.commands.close(.inspect, reason: error)
        // ระหว่างต่อใหม่เอง รอบถัดไปเริ่มนับเลย หน้าจอจึงเห็น "ต่อไม่ได้" เฉพาะเมื่อครบทุกรอบ
        if !(self.timer.isActive && self.timer.next()) { self.sendLink("disconnected", reason: error, code: code) }
      } else {
        self.timer.stop()
        self.sendLink("connected")
      }
      done(error)
    }
  }

  private func sendLink(_ state: String, reason: LoopBleError? = nil, code: Int? = nil) {
    var event: [String: Any] = ["state": state]
    if let reason { event["reason"] = reason.rawValue }
    if let code { event["systemCode"] = code }
    if timer.isActive {
      event["round"] = timer.position.round
      event["rounds"] = timer.position.rounds
    }
    sendEvent("onLink", event)
  }

  private func withPeripheral(
    _ promise: Promise, _ work: @escaping (CBPeripheral, @escaping (Result<Any, LoopBleError>) -> Void) -> Void
  ) {
    access.queue.async {
      guard self.connector.isConnected, let peripheral = self.connector.peripheral else {
        return self.reject(promise, LoopBleError.notConnected)
      }
      work(peripheral) { result in
        switch result {
        case .success(let value): promise.resolve(value)
        case .failure(let error): self.reject(promise, error)
        }
      }
    }
  }

  private func reject(_ promise: Promise, _ error: Error) {
    let code = (error as? LoopBleError)?.rawValue ?? "CONNECTION_FAILED"
    promise.reject(Exception(name: "LoopBleError", description: code, code: code))
  }
}
