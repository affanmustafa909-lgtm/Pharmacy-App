package com.facebook.react;

import android.app.Application;
import android.content.Context;
import android.content.res.Resources;

import com.facebook.react.ReactPackage;
import com.facebook.react.shell.MainPackageConfig;
import com.facebook.react.shell.MainReactPackage;
import java.util.Arrays;
import java.util.ArrayList;

@SuppressWarnings("deprecation")
public class PackageList {
  private Application application;
  private ReactNativeHost reactNativeHost;
  private MainPackageConfig mConfig;

  public PackageList(ReactNativeHost reactNativeHost) {
    this(reactNativeHost, null);
  }

  public PackageList(Application application) {
    this(application, null);
  }

  public PackageList(ReactNativeHost reactNativeHost, MainPackageConfig config) {
    this.reactNativeHost = reactNativeHost;
    mConfig = config;
  }

  public PackageList(Application application, MainPackageConfig config) {
    this.reactNativeHost = null;
    this.application = application;
    mConfig = config;
  }

  private ReactNativeHost getReactNativeHost() {
    return this.reactNativeHost;
  }

  private Resources getResources() {
    return this.getApplication().getResources();
  }

  private Application getApplication() {
    if (this.reactNativeHost == null) return this.application;
    return this.reactNativeHost.getApplication();
  }

  private Context getApplicationContext() {
    return this.getApplication().getApplicationContext();
  }

  public ArrayList<ReactPackage> getPackages() {
    return new ArrayList<>(Arrays.<ReactPackage>asList(
      new MainReactPackage(mConfig),
      // @react-native-async-storage/async-storage
      new com.reactnativecommunity.asyncstorage.AsyncStoragePackage(),
      // @react-native-community/blur
      new com.reactnativecommunity.blurview.BlurViewPackage(),
      // react-native-gesture-handler
      new com.swmansion.gesturehandler.RNGestureHandlerPackage(),
      // react-native-haptic-feedback
      new com.mkuczera.RNReactNativeHapticFeedbackPackage(),
      // react-native-image-picker
      new com.imagepicker.ImagePickerPackage(),
      // react-native-linear-gradient
      new com.BV.LinearGradient.LinearGradientPackage(),
      // react-native-reanimated
      new com.swmansion.reanimated.ReanimatedPackage(),
      // react-native-safe-area-context
      new com.th3rdwave.safeareacontext.SafeAreaContextPackage(),
      // react-native-screens
      new com.swmansion.rnscreens.RNScreensPackage(),
      // react-native-share
      new cl.json.RNSharePackage(),
      // react-native-svg
      new com.horcrux.svg.SvgPackage(),
      // react-native-vector-icons
      new com.oblador.vectoricons.VectorIconsPackage(),
      // react-native-view-shot
      new fr.greweb.reactnativeviewshot.RNViewShotPackage(),
      // react-native-vision-camera
      new com.mrousavy.camera.react.CameraPackage(),
      // react-native-webview
      new com.reactnativecommunity.webview.RNCWebViewPackage(),
      // react-native-worklets
      new com.swmansion.worklets.WorkletsPackage()
    ));
  }
}