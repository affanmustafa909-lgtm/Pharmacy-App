package com.hera.pharmacy

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging

class HeraPushModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "HeraPush"

  override fun initialize() {
    super.initialize()
    instance = this
    ensureChannelInternal()
  }

  override fun invalidate() {
    if (instance === this) instance = null
    super.invalidate()
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // Required for NativeEventEmitter.
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required for NativeEventEmitter.
  }

  @ReactMethod
  fun ensureChannel(promise: Promise) {
    try {
      ensureChannelInternal()
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("CHANNEL_FAILED", error)
    }
  }

  @ReactMethod
  fun getToken(promise: Promise) {
    try {
      if (FirebaseApp.getApps(reactContext).isEmpty()) {
        promise.resolve(null)
        return
      }
      FirebaseMessaging.getInstance().token
        .addOnSuccessListener { token -> promise.resolve(token) }
        .addOnFailureListener { promise.resolve(null) }
    } catch (_: Exception) {
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun getInitialNotification(promise: Promise) {
    val payload = pendingOpen
    pendingOpen = null
    promise.resolve(payload)
  }

  private fun ensureChannelInternal() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = reactContext.getSystemService(NotificationManager::class.java) ?: return
    val channel = NotificationChannel(
      CHANNEL_ID,
      "Hera updates",
      NotificationManager.IMPORTANCE_HIGH,
    )
    channel.description = "Order, refill, and account updates"
    manager.createNotificationChannel(channel)
  }

  private fun emit(event: String, payload: Any?) {
    if (!reactContext.hasActiveReactInstance()) return
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(event, payload)
  }

  companion object {
    const val CHANNEL_ID = "hera_customer_orders_v1"
    private var instance: HeraPushModule? = null
    private var pendingOpen: WritableMap? = null

    fun captureIntent(intent: Intent?) {
      val extras = intent?.extras ?: return
      val map = Arguments.createMap()
      var hasData = false
      for (key in extras.keySet()) {
        val value = extras.get(key)?.toString() ?: continue
        if (key == "type" || key == "orderNumber" || key == "notificationId" ||
          key == "subscriptionId" || key == "storeId" || key == "kind" ||
          key == "prescriptionNumber" || key == "reminderId" || key == "threadId" ||
          key == "productId" || key == "status"
        ) {
          map.putString(key, value)
          hasData = true
        }
      }
      if (!hasData) return
      pendingOpen = map
      instance?.emit("HeraPushOpened", map)
    }

    fun emitToken(token: String) {
      instance?.emit("HeraPushToken", token)
    }

    fun emitReceived(message: com.google.firebase.messaging.RemoteMessage? = null) {
      val map = Arguments.createMap()
      message?.data?.forEach { (key, value) -> map.putString(key, value) }
      message?.notification?.title?.let { map.putString("title", it) }
      message?.notification?.body?.let { map.putString("body", it) }
      instance?.emit("HeraPushReceived", map)
    }
  }
}
