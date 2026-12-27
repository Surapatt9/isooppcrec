package expo.modules.majdomoloopble.inspect

import android.annotation.SuppressLint
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.os.SystemClock
import expo.modules.majdomoloopble.core.BluetoothAccess
import expo.modules.majdomoloopble.core.LoopBleError
import expo.modules.majdomoloopble.core.LoopBleException

/** ฟังสิ่งที่เครื่องรอบตัวประกาศ: ชื่อ ความแรงสัญญาณ รหัสผู้ผลิต และรายการ service ไม่เชื่อมต่อกับเครื่องใด */
@SuppressLint("MissingPermission") // access.ready() ตรวจสิทธิ์ก่อนทุกครั้ง
class LoopScanner(private val access: BluetoothAccess) {
  private var callback: ScanCallback? = null
  private val end = Runnable { stop("finished") }
  private val lastSent = HashMap<String, Long>()
  private val recentStarts = ArrayDeque<Long>()

  var onDevice: ((Map<String, Any?>) -> Unit)? = null
  var onEnd: ((String) -> Unit)? = null

  fun start(seconds: Double) {
    val scanner = access.ready().bluetoothLeScanner ?: throw LoopBleException(LoopBleError.BLUETOOTH_OFF)
    access.checkLocationForScan()
    stop("stopped")

    // Android หยุดส่งผลเงียบ ๆ เมื่อเริ่มค้นหาเกิน 5 ครั้งใน 30 วินาที จึงกันไว้เองเพื่อบอกผู้ใช้ได้
    val now = SystemClock.elapsedRealtime()
    while (recentStarts.isNotEmpty() && now - recentStarts.first() > 30_000) recentStarts.removeFirst()
    if (recentStarts.size >= 5) throw LoopBleException(LoopBleError.SCAN_TOO_OFTEN)
    recentStarts.addLast(now)

    lastSent.clear()
    val listener = object : ScanCallback() {
      override fun onScanResult(callbackType: Int, result: ScanResult) {
        access.handler.post { if (callback === this) discovered(result) }
      }

      override fun onScanFailed(errorCode: Int) {
        access.handler.post { if (callback === this) stop(LoopBleError.SCAN_FAILED.name) }
      }
    }
    callback = listener
    scanner.startScan(null, ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), listener)
    access.handler.postDelayed(end, (seconds * 1000).toLong())
  }

  fun stop(reason: String) {
    val listener = callback ?: return
    callback = null
    access.handler.removeCallbacks(end)
    // ปิดบลูทูธไปแล้ว การค้นหาหยุดเอง และ ready() จะแจ้งว่าใช้ไม่ได้
    runCatching { access.ready().bluetoothLeScanner?.stopScan(listener) }
    onEnd?.invoke(reason)
  }

  private fun discovered(result: ScanResult) {
    val id = result.device.address
    // เครื่องหนึ่งประกาศหลายครั้งต่อวินาที ส่งให้หน้าจอไม่เกินครึ่งวินาทีต่อครั้งก็พอ
    val now = SystemClock.elapsedRealtime()
    if (now - (lastSent[id] ?: -1000) < 500) return
    lastSent[id] = now

    val record = result.scanRecord
    val makers = record?.manufacturerSpecificData
    onDevice?.invoke(
      mapOf(
        "id" to id,
        "name" to record?.deviceName,
        "rssi" to result.rssi,
        // ส่งเฉพาะรหัสผู้ผลิต ข้อมูลที่ตามหลังมี MAC จึงไม่ส่งต่อ
        "companyIds" to (0 until (makers?.size() ?: 0)).map { makers!!.keyAt(it) },
        "serviceUuids" to (record?.serviceUuids?.map { it.uuid.toString() } ?: emptyList()),
      ),
    )
  }
}
