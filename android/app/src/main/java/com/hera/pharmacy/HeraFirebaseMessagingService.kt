package com.hera.pharmacy

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class HeraFirebaseMessagingService : FirebaseMessagingService() {
  override fun onNewToken(token: String) {
    HeraPushModule.emitToken(token)
  }

  override fun onMessageReceived(message: RemoteMessage) {
    HeraPushModule.emitReceived(message)
  }
}
