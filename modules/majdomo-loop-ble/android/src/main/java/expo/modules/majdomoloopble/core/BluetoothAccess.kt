package expo.modules.majdomoloopble.core

import android.Manifest
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import expo.modules.interfaces.permissions.Permissions
import expo.modules.interfaces.permissions.PermissionsResponse
import expo.modules.interfaces.permissions.PermissionsStatus

/** สิทธิ์และสถานะบลูทูธ Android 12 ขึ้นไปใช้สิทธิ์บลูทูธ รุ่น 8–11 ระบบบังคับให้ใช้สิทธิ์ตำแหน่ง */
class BluetoothAccess(private val context: Context) {
  private val thread = HandlerThread("isoop-bluetooth").apply { start() }

  /** ทุกงานของบลูทูธทำบน handler นี้ */
  val handler = Handler(thread.looper)

  val adapter: BluetoothAdapter? =
    (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

  var onState: ((String) -> Unit)? = null

  private val receiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      handler.post { onState?.invoke(bluetooth) }
    }
  }

  private val needed: Array<String> =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
    } else {
      arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
    }

  init {
    ContextCompat.registerReceiver(
      context, receiver, IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED), ContextCompat.RECEIVER_EXPORTED,
    )
  }

  fun close() {
    context.unregisterReceiver(receiver)
    thread.quitSafely()
  }

  private val isAllowed
    get() = needed.all { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED }

  val bluetooth: String
    get() = when (adapter?.state) {
      null -> "unsupported"
      BluetoothAdapter.STATE_ON -> "on"
      BluetoothAdapter.STATE_OFF -> "off"
      else -> "unknown"
    }

  fun read(permissions: Permissions, done: (Map<String, String>) -> Unit) {
    permissions.getPermissions({ done(snapshot(it)) }, *needed)
  }

  fun request(permissions: Permissions, done: (Map<String, String>) -> Unit) {
    permissions.askForPermissions({ done(snapshot(it)) }, *needed)
  }

  /** บลูทูธที่พร้อมใช้ หรือสาเหตุที่ยังใช้ไม่ได้ */
  fun ready(): BluetoothAdapter {
    val adapter = adapter ?: throw LoopBleException(LoopBleError.BLUETOOTH_UNSUPPORTED)
    if (!isAllowed) throw LoopBleException(LoopBleError.NO_PERMISSION)
    if (adapter.state != BluetoothAdapter.STATE_ON) throw LoopBleException(LoopBleError.BLUETOOTH_OFF)
    return adapter
  }

  /** Android 8–11 ค้นหาไม่พบอะไรเลยเมื่อปิดตำแหน่งของมือถือ จึงต้องบอกผู้ใช้ก่อน */
  fun checkLocationForScan() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return
    val location = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    if (!LocationManagerCompat.isLocationEnabled(location)) throw LoopBleException(LoopBleError.LOCATION_OFF)
  }

  private fun snapshot(result: Map<String, PermissionsResponse>): Map<String, String> {
    val answers = result.values
    val permission = when {
      isAllowed -> "granted"
      answers.any { it.status == PermissionsStatus.DENIED && !it.canAskAgain } -> "blocked"
      answers.any { it.status == PermissionsStatus.DENIED } -> "denied"
      else -> "undetermined"
    }
    return mapOf("permission" to permission, "bluetooth" to bluetooth)
  }
}
