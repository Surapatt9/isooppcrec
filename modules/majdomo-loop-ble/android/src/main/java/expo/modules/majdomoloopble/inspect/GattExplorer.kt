package expo.modules.majdomoloopble.inspect

import android.annotation.SuppressLint
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCharacteristic
import android.util.Base64
import expo.modules.majdomoloopble.core.CommandQueue
import expo.modules.majdomoloopble.core.LoopBleError
import expo.modules.majdomoloopble.core.Outcome
import java.util.UUID

/**
 * อ่านรายการ service, characteristic, คุณสมบัติ และค่าที่เปิดให้อ่าน
 * ไฟล์นี้ต้องไม่มีคำสั่งเขียน และไม่สมัครรับ Notify เพราะการสมัครคือการเขียนลงเครื่อง (scripts/check-read-only.mjs ตรวจให้)
 */
@SuppressLint("MissingPermission") // เรียกได้เฉพาะเมื่อ LoopConnector เชื่อมสำเร็จแล้ว ซึ่งตรวจสิทธิ์ก่อนเชื่อม
class GattExplorer(private val commands: CommandQueue) : LoopConnector.Reads {
  fun explore(gatt: BluetoothGatt, seconds: Double, done: (Outcome) -> Unit) {
    commands.add("explore", seconds, { gatt.discoverServices() }, done)
  }

  @Suppress("DEPRECATION")
  fun read(gatt: BluetoothGatt, service: String, characteristic: String, seconds: Double, done: (Outcome) -> Unit) {
    val found = runCatching {
      gatt.getService(UUID.fromString(service))?.getCharacteristic(UUID.fromString(characteristic))
    }.getOrNull()
    if (found == null || found.properties and BluetoothGattCharacteristic.PROPERTY_READ == 0) {
      return done(Outcome.failure(LoopBleError.READ_NOT_ALLOWED))
    }
    commands.add(key(found), seconds, { gatt.readCharacteristic(found) }, done)
  }

  fun readRssi(gatt: BluetoothGatt, seconds: Double, done: (Outcome) -> Unit) {
    commands.add("rssi", seconds, { gatt.readRemoteRssi() }, done)
  }

  override fun servicesDiscovered(gatt: BluetoothGatt, status: Int) {
    if (status != BluetoothGatt.GATT_SUCCESS) {
      return commands.complete("explore", Outcome.failure(LoopBleError.READ_FAILED))
    }
    val services = gatt.services.map { service ->
      mapOf(
        "uuid" to service.uuid.toString(),
        "characteristics" to service.characteristics.map {
          mapOf("uuid" to it.uuid.toString(), "properties" to names(it.properties))
        },
      )
    }
    commands.complete("explore", Outcome.success(services))
  }

  override fun valueRead(characteristic: BluetoothGattCharacteristic, value: ByteArray?, status: Int) {
    val ok = status == BluetoothGatt.GATT_SUCCESS && value != null
    commands.complete(
      key(characteristic),
      if (ok) Outcome.success(Base64.encodeToString(value, Base64.NO_WRAP)) else Outcome.failure(LoopBleError.READ_FAILED),
    )
  }

  override fun rssiRead(rssi: Int, status: Int) {
    commands.complete("rssi", if (status == BluetoothGatt.GATT_SUCCESS) Outcome.success(rssi) else Outcome.failure(LoopBleError.READ_FAILED))
  }

  private fun key(c: BluetoothGattCharacteristic) = "read:${c.service.uuid}/${c.uuid}"

  private fun names(properties: Int): List<String> {
    val known = listOf(
      BluetoothGattCharacteristic.PROPERTY_READ to "read",
      BluetoothGattCharacteristic.PROPERTY_WRITE to "write",
      BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE to "writeWithoutResponse",
      BluetoothGattCharacteristic.PROPERTY_NOTIFY to "notify",
      BluetoothGattCharacteristic.PROPERTY_INDICATE to "indicate",
      BluetoothGattCharacteristic.PROPERTY_BROADCAST to "broadcast",
    )
    val names = known.filter { properties and it.first != 0 }.map { it.second }
    val rest = properties and known.fold(0) { all, (bit, _) -> all or bit }.inv()
    return if (rest == 0) names else names + "other"
  }
}
