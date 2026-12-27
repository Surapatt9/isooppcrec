package expo.modules.majdomoloopble

import android.bluetooth.BluetoothGatt
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.majdomoloopble.core.BluetoothAccess
import expo.modules.majdomoloopble.core.CommandQueue
import expo.modules.majdomoloopble.core.LoopBleError
import expo.modules.majdomoloopble.core.LoopBleException
import expo.modules.majdomoloopble.core.Outcome
import expo.modules.majdomoloopble.core.ReconnectTimer
import expo.modules.majdomoloopble.inspect.GattExplorer
import expo.modules.majdomoloopble.inspect.LoopConnector
import expo.modules.majdomoloopble.inspect.LoopScanner

/** รับคำสั่งจาก TypeScript และส่งเหตุการณ์กลับ ทุกงานทำบน handler เดียวของบลูทูธ */
class MajdomoLoopBleModule : Module() {
  private lateinit var access: BluetoothAccess
  private lateinit var commands: CommandQueue
  private lateinit var timer: ReconnectTimer
  private lateinit var scanner: LoopScanner
  private lateinit var connector: LoopConnector
  private lateinit var explorer: GattExplorer

  override fun definition() = ModuleDefinition {
    Name("MajdomoLoopBluetoothEngine")
    Events("onBluetooth", "onDevice", "onScanEnd", "onLink")

    OnCreate {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      access = BluetoothAccess(context.applicationContext)
      commands = CommandQueue(access.handler)
      timer = ReconnectTimer(access.handler)
      scanner = LoopScanner(access)
      connector = LoopConnector(context.applicationContext, access)
      explorer = GattExplorer(commands)
      connectEvents()
    }

    OnDestroy {
      access.handler.post {
        timer.stop()
        scanner.stop("stopped")
        commands.close(CommandQueue.Mode.INSPECT, LoopBleError.CANCELLED)
        connector.disconnect()
        access.close()
      }
    }

    AsyncFunction("getAccess") { promise: Promise -> access.read(permissions()) { promise.resolve(it) } }

    AsyncFunction("requestAccess") { promise: Promise -> access.request(permissions()) { promise.resolve(it) } }

    AsyncFunction("startScan") { seconds: Double, promise: Promise ->
      access.handler.post {
        try {
          scanner.start(seconds)
          promise.resolve(null)
        } catch (e: LoopBleException) {
          reject(promise, e.error)
        }
      }
    }

    AsyncFunction("stopScan") { promise: Promise ->
      access.handler.post {
        scanner.stop("stopped")
        promise.resolve(null)
      }
    }

    AsyncFunction("connect") { id: String, seconds: Double, promise: Promise ->
      access.handler.post {
        timer.stop()
        connect(id, seconds) { error -> if (error == null) promise.resolve(null) else reject(promise, error) }
      }
    }

    AsyncFunction("reconnect") { id: String, delays: List<Int>, seconds: Double, promise: Promise ->
      access.handler.post {
        timer.start(delays) { connect(id, seconds) {} }
        promise.resolve(null)
      }
    }

    AsyncFunction("stopReconnect") { promise: Promise ->
      access.handler.post {
        timer.stop()
        promise.resolve(null)
      }
    }

    AsyncFunction("disconnect") { promise: Promise ->
      access.handler.post {
        timer.stop()
        commands.close(CommandQueue.Mode.INSPECT, LoopBleError.CANCELLED)
        connector.disconnect()
        sendEvent("onLink", mapOf("state" to "disconnected"))
        promise.resolve(null)
      }
    }

    AsyncFunction("explore") { seconds: Double, promise: Promise ->
      withGatt(promise) { gatt, done -> explorer.explore(gatt, seconds, done) }
    }

    AsyncFunction("read") { service: String, characteristic: String, seconds: Double, promise: Promise ->
      withGatt(promise) { gatt, done -> explorer.read(gatt, service, characteristic, seconds, done) }
    }

    AsyncFunction("readRssi") { seconds: Double, promise: Promise ->
      withGatt(promise) { gatt, done -> explorer.readRssi(gatt, seconds, done) }
    }
  }

  private fun permissions(): Permissions = appContext.permissions ?: throw Exceptions.PermissionsModuleNotFound()

  private fun connectEvents() {
    connector.reads = explorer
    scanner.onDevice = { sendEvent("onDevice", it) }
    scanner.onEnd = { sendEvent("onScanEnd", mapOf("reason" to it)) }
    timer.onTick = { round, rounds, left ->
      sendEvent("onLink", mapOf("state" to "waiting", "round" to round, "rounds" to rounds, "secondsLeft" to left))
    }
    access.onState = { state ->
      sendEvent("onBluetooth", mapOf("bluetooth" to state))
      if (state != "on") {
        scanner.stop(LoopBleError.BLUETOOTH_OFF.name)
        connector.bluetoothWentOff()
      }
    }
    connector.onLost = { status ->
      commands.close(CommandQueue.Mode.INSPECT, LoopBleError.CONNECTION_LOST)
      sendLink("disconnected", if (access.bluetooth == "on") LoopBleError.CONNECTION_LOST else LoopBleError.BLUETOOTH_OFF, status)
    }
  }

  private fun connect(id: String, seconds: Double, done: (LoopBleError?) -> Unit) {
    if (connector.isBusy) return done(LoopBleError.BUSY)
    try {
      commands.open(CommandQueue.Mode.INSPECT)
    } catch (e: LoopBleException) {
      return done(e.error)
    }
    scanner.stop("stopped")
    sendLink("connecting")
    connector.connect(id, seconds) { error, status ->
      if (error == null) {
        timer.stop()
        sendLink("connected")
      } else {
        commands.close(CommandQueue.Mode.INSPECT, error)
        // ระหว่างต่อใหม่เอง รอบถัดไปเริ่มนับเลย หน้าจอจึงเห็น "ต่อไม่ได้" เฉพาะเมื่อครบทุกรอบ
        if (!(timer.isActive && timer.next())) sendLink("disconnected", error, status)
      }
      done(error)
    }
  }

  private fun sendLink(state: String, reason: LoopBleError? = null, status: Int? = null) {
    val event = mutableMapOf<String, Any?>("state" to state)
    reason?.let { event["reason"] = it.name }
    status?.let { event["systemCode"] = it }
    if (timer.isActive) {
      event["round"] = timer.round
      event["rounds"] = timer.rounds
    }
    sendEvent("onLink", event)
  }

  private fun withGatt(promise: Promise, work: (BluetoothGatt, (Outcome) -> Unit) -> Unit) {
    access.handler.post {
      val gatt = connector.gatt.takeIf { connector.isConnected } ?: return@post reject(promise, LoopBleError.NOT_CONNECTED)
      work(gatt) { outcome ->
        if (outcome.error == null) promise.resolve(outcome.value) else reject(promise, outcome.error)
      }
    }
  }

  private fun reject(promise: Promise, error: LoopBleError) = promise.reject(error.name, error.name, null)
}
