package expo.modules.majdomoloopble.inspect

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.os.Build
import expo.modules.majdomoloopble.core.BluetoothAccess
import expo.modules.majdomoloopble.core.LoopBleError
import expo.modules.majdomoloopble.core.LoopBleException

/** เชื่อมหนึ่งเครื่องเพื่อตรวจสอบ ยกเลิก และหยุดเองเมื่อหมดเวลา */
@SuppressLint("MissingPermission") // access.ready() ตรวจสิทธิ์ก่อนทุกครั้ง
class LoopConnector(private val context: Context, private val access: BluetoothAccess) {
  /** ผลการอ่านจาก GATT ส่งต่อให้ GattExplorer */
  interface Reads {
    fun servicesDiscovered(gatt: BluetoothGatt, status: Int)
    fun valueRead(characteristic: BluetoothGattCharacteristic, value: ByteArray?, status: Int)
    fun rssiRead(rssi: Int, status: Int)
  }

  var reads: Reads? = null

  /** หลุดเองหลังเชื่อมสำเร็จแล้ว ไม่ใช่การยกเลิกจากผู้ใช้ */
  var onLost: ((Int) -> Unit)? = null

  var gatt: BluetoothGatt? = null
    private set
  var isConnected = false
    private set

  val isBusy get() = connecting != null || isConnected

  private var connecting: ((LoopBleError?, Int?) -> Unit)? = null
  private val deadline = Runnable { finishConnecting(LoopBleError.TIMEOUT, null) }

  fun connect(id: String, seconds: Double, done: (LoopBleError?, Int?) -> Unit) {
    if (isBusy) return done(LoopBleError.BUSY, null)
    val adapter = try {
      access.ready()
    } catch (e: LoopBleException) {
      return done(e.error, null)
    }
    if (!BluetoothAdapter.checkBluetoothAddress(id)) return done(LoopBleError.UNKNOWN_DEVICE, null)
    connecting = done
    access.handler.postDelayed(deadline, (seconds * 1000).toLong())
    gatt = adapter.getRemoteDevice(id).connectGatt(
      context, false, callback, BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_1M_MASK, access.handler,
    )
    if (gatt == null) finishConnecting(LoopBleError.CONNECTION_FAILED, null)
  }

  fun disconnect() {
    if (connecting != null) return finishConnecting(LoopBleError.CANCELLED, null)
    forget()
  }

  /** บลูทูธถูกปิด บางรุ่นไม่แจ้งการหลุดทีละเครื่องในกรณีนี้ */
  fun bluetoothWentOff() {
    if (connecting != null) return finishConnecting(LoopBleError.BLUETOOTH_OFF, null)
    if (!isConnected) return
    forget()
    onLost?.invoke(BluetoothGatt.GATT_SUCCESS)
  }

  private val callback = object : BluetoothGattCallback() {
    override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
      if (gatt !== this@LoopConnector.gatt) return
      if (newState == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
        isConnected = true
        finishConnecting(null, null)
      } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
        if (connecting != null) return finishConnecting(LoopBleError.CONNECTION_FAILED, status)
        if (!isConnected) return
        forget()
        onLost?.invoke(status)
      }
    }

    override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
      reads?.servicesDiscovered(gatt, status)
    }

    // Android 13 ขึ้นไปเรียกเมธอดนี้
    override fun onCharacteristicRead(
      gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray, status: Int,
    ) {
      reads?.valueRead(characteristic, value, status)
    }

    // Android 12 ลงไปเรียกเมธอดนี้
    @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
    override fun onCharacteristicRead(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) reads?.valueRead(characteristic, characteristic.value, status)
    }

    override fun onReadRemoteRssi(gatt: BluetoothGatt, rssi: Int, status: Int) {
      reads?.rssiRead(rssi, status)
    }
  }

  private fun finishConnecting(error: LoopBleError?, status: Int?) {
    access.handler.removeCallbacks(deadline)
    val done = connecting ?: return
    connecting = null
    if (error != null) forget()
    done(error, status)
  }

  /** ปิด GATT ทุกครั้ง มิฉะนั้น Android จะเหลือช่องเชื่อมต่อค้างจนเชื่อมใหม่ไม่ได้ */
  private fun forget() {
    isConnected = false
    val old = gatt ?: return
    gatt = null
    old.disconnect()
    old.close()
  }
}
