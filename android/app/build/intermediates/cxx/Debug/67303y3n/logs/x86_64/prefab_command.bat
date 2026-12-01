@echo off
"C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.21.10002-hotspot\\bin\\java" ^
  --enable-native-access ^
  ALL-UNNAMED ^
  --class-path ^
  "C:\\Users\\Al Rehman Computer\\.gradle\\caches\\modules-2\\files-2.1\\com.google.prefab\\cli\\2.1.0\\aa32fec809c44fa531f01dcfb739b5b3304d3050\\cli-2.1.0-all.jar" ^
  com.google.prefab.cli.AppKt ^
  --build-system ^
  cmake ^
  --platform ^
  android ^
  --abi ^
  x86_64 ^
  --os-version ^
  26 ^
  --stl ^
  c++_shared ^
  --ndk-version ^
  27 ^
  --output ^
  "C:\\Users\\ALREHM~1\\AppData\\Local\\Temp\\agp-prefab-staging3597785486546094923\\staged-cli-output" ^
  "D:\\Pharmacy-App\\android\\app\\build\\intermediates\\cxx\\refs\\react-native-reanimated\\3c42375s" ^
  "D:\\Pharmacy-App\\android\\app\\build\\intermediates\\cxx\\refs\\react-native-vision-camera\\3a3p382e" ^
  "D:\\Pharmacy-App\\android\\app\\build\\intermediates\\cxx\\refs\\react-native-worklets\\2k695s17" ^
  "C:\\Users\\Al Rehman Computer\\.gradle\\caches\\9.4.1\\transforms\\ff4fb6b267fed88ff4266fc3d1d67f55\\transformed\\react-android-0.88.0-debug\\prefab" ^
  "C:\\Users\\Al Rehman Computer\\.gradle\\caches\\9.4.1\\transforms\\b1b7728b66f520ef71bfbc3b90079b60\\transformed\\hermes-android-260318099.0.4-debug\\prefab" ^
  "C:\\Users\\Al Rehman Computer\\.gradle\\caches\\9.4.1\\transforms\\d9cd681e73f552020dc6884beb2fdec5\\transformed\\fbjni-0.7.0\\prefab"
