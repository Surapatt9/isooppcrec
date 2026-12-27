import Foundation

/// นับถอยหลังแต่ละรอบก่อนต่อใหม่ จำนวนรอบและเวลากำหนดจาก deviceConnector.ts
/// อยู่ฝั่ง native เพราะส่วน TypeScript อาจหยุดเมื่อแอปอยู่เบื้องหลัง
final class ReconnectTimer {
  private let queue: DispatchQueue
  private var delays: [Int] = []
  private var round = 0
  private var timer: DispatchSourceTimer?
  private var attempt: (() -> Void)?

  /// รอบ จำนวนรอบ และวินาทีที่เหลือ
  var onTick: ((Int, Int, Int) -> Void)?

  init(queue: DispatchQueue) {
    self.queue = queue
  }

  var isActive: Bool { attempt != nil }
  var position: (round: Int, rounds: Int) { (round, delays.count) }

  func start(delays: [Int], attempt: @escaping () -> Void) {
    stop()
    self.delays = delays
    self.attempt = attempt
    _ = next()
  }

  /// เริ่มรอบถัดไป คืน false เมื่อครบทุกรอบแล้ว
  func next() -> Bool {
    timer?.cancel()
    timer = nil
    guard attempt != nil, round < delays.count else {
      stop()
      return false
    }
    var secondsLeft = delays[round]
    round += 1
    onTick?(round, delays.count, secondsLeft)
    let ticking = DispatchSource.makeTimerSource(queue: queue)
    ticking.schedule(deadline: .now() + 1, repeating: 1)
    ticking.setEventHandler { [weak self] in
      guard let self else { return }
      secondsLeft -= 1
      if secondsLeft > 0 {
        self.onTick?(self.round, self.delays.count, secondsLeft)
      } else {
        self.timer?.cancel()
        self.timer = nil
        self.attempt?()
      }
    }
    timer = ticking
    ticking.resume()
    return true
  }

  func stop() {
    timer?.cancel()
    timer = nil
    attempt = nil
    delays = []
    round = 0
  }
}
