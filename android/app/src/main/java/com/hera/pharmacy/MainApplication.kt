package com.hera.pharmacy

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here.
        },
      // When false, JS loads from assets://index.android.bundle instead of Metro.
      // Prevents repeating "Unable to load script" when adb reverse to :8081 drops.
      useDevSupport = BuildConfig.HERA_USE_METRO,
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
