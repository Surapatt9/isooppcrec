package expo.modules.majdomoloopble.core

import android.os.Handler

/** รหัสข้อผิดพลาดที่ส่งให้ TypeScript ต้องตรงกับ BleErrorCode ใน MajdomoLoopBle.types.ts */
enum class LoopBleError {
  BLUETOOTH_OFF,
  BLUETOOTH_UNSUPPORTED,
  NO_PERMISSION,
  LOCATION_OFF,
  SCAN_TOO_OFTEN,
  SCAN_FAILED,
  BUSY,
  UNKNOWN_DEVICE,
  CONNECTION_FAILED,
  CONNECTION_LOST,
  NOT_CONNECTED,
  TIMEOUT,
  READ_NOT_ALLOWED,
  READ_FAILED,
  CANCELLED,
}

class LoopBleException(val error: LoopBleError) : Exception(error.name)

/** ผลของหนึ่งคำสั่ง มีค่า หรือมีสาเหตุที่ไม่สำเร็จ อย่างใดอย่างหนึ่ง */
class Outcome private constructor(val value: Any?, val error: LoopBleError?) {
  companion object {
    fun success(value: Any?) = Outcome(value, null)
    fun failure(error: LoopBleError) = Outcome(null, error)
  }
}

/**
 * คิวเดียวของทุกคำสั่งถึงสายรัด ทำทีละคำสั่ง มีเวลาหมดอายุ และเปิดได้ครั้งละหนึ่งโหมด
 * ทุกฟังก์ชันต้องเรียกบน handler ของบลูทูธเท่านั้น
 */
class CommandQueue(private val handler: Handler) {
  enum class Mode { INSPECT, SDK }

  /** start คืน false เมื่อระบบไม่รับคำสั่ง */
  private class Command(val key: String, val millis: Long, val start: () -> Boolean, val finish: (Outcome) -> Unit) {
    var deadline: Runnable? = null
  }

  private var mode: Mode? = null
  private var running: Command? = null
  private val waiting = ArrayDeque<Command>()

  fun open(wanted: Mode) {
    if (mode != null && mode != wanted) throw LoopBleException(LoopBleError.BUSY)
    mode = wanted
  }

  /** ปิดโหมดและแจ้งคำสั่งที่ค้างอยู่ทั้งหมดว่าไม่สำเร็จ */
  fun close(current: Mode, reason: LoopBleError) {
    if (mode != current) return
    val unfinished = listOfNotNull(running) + waiting
    running?.deadline?.let(handler::removeCallbacks)
    running = null
    waiting.clear()
    mode = null
    unfinished.forEach { it.finish(Outcome.failure(reason)) }
  }

  fun add(key: String, seconds: Double, start: () -> Boolean, finish: (Outcome) -> Unit) {
    if (mode == null) return finish(Outcome.failure(LoopBleError.NOT_CONNECTED))
    waiting.addLast(Command(key, (seconds * 1000).toLong(), start, finish))
    runNext()
  }

  /** รับผลของคำสั่งที่กำลังทำ ผลที่มาช้าของคำสั่งก่อนหน้าจะมี key ไม่ตรงและถูกทิ้ง */
  fun complete(key: String, outcome: Outcome) {
    val command = running?.takeIf { it.key == key } ?: return
    command.deadline?.let(handler::removeCallbacks)
    running = null
    command.finish(outcome)
    runNext()
  }

  private fun runNext() {
    if (running != null) return
    val command = waiting.removeFirstOrNull() ?: return
    running = command
    val deadline = Runnable { complete(command.key, Outcome.failure(LoopBleError.TIMEOUT)) }
    command.deadline = deadline
    handler.postDelayed(deadline, command.millis)
    if (!command.start()) complete(command.key, Outcome.failure(LoopBleError.READ_FAILED))
  }
}
