package expo.modules.majdomoloopble.core

import android.os.Handler

/**
 * นับถอยหลังแต่ละรอบก่อนต่อใหม่ จำนวนรอบและเวลากำหนดจาก deviceConnector.ts
 * อยู่ฝั่ง native เพราะส่วน TypeScript อาจหยุดเมื่อแอปอยู่เบื้องหลัง
 */
class ReconnectTimer(private val handler: Handler) {
  private var delays: List<Int> = emptyList()
  private var attempt: (() -> Unit)? = null
  private var tick: Runnable? = null

  var round = 0
    private set
  val rounds get() = delays.size
  val isActive get() = attempt != null

  /** รอบ จำนวนรอบ และวินาทีที่เหลือ */
  var onTick: ((Int, Int, Int) -> Unit)? = null

  fun start(delays: List<Int>, attempt: () -> Unit) {
    stop()
    this.delays = delays
    this.attempt = attempt
    next()
  }

  /** เริ่มรอบถัดไป คืน false เมื่อครบทุกรอบแล้ว */
  fun next(): Boolean {
    tick?.let(handler::removeCallbacks)
    val connect = attempt
    if (connect == null || round >= delays.size) {
      stop()
      return false
    }
    var secondsLeft = delays[round]
    round += 1
    onTick?.invoke(round, delays.size, secondsLeft)
    val ticking = object : Runnable {
      override fun run() {
        secondsLeft -= 1
        if (secondsLeft > 0) {
          onTick?.invoke(round, delays.size, secondsLeft)
          handler.postDelayed(this, 1000)
        } else {
          tick = null
          connect()
        }
      }
    }
    tick = ticking
    handler.postDelayed(ticking, 1000)
    return true
  }

  fun stop() {
    tick?.let(handler::removeCallbacks)
    tick = null
    attempt = null
    delays = emptyList()
    round = 0
  }
}
