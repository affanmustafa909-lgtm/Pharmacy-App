@echo off
"C:\\Users\\Al Rehman Computer\\AppData\\Local\\Android\\Sdk\\cmake\\3.22.1\\bin\\cmake.exe" ^
  "-HD:\\Pharmacy-App\\node_modules\\react-native\\ReactAndroid\\cmake-utils\\default-app-setup" ^
  "-DCMAKE_SYSTEM_NAME=Android" ^
  "-DCMAKE_EXPORT_COMPILE_COMMANDS=ON" ^
  "-DCMAKE_SYSTEM_VERSION=26" ^
  "-DANDROID_PLATFORM=android-26" ^
  "-DANDROID_ABI=x86_64" ^
  "-DCMAKE_ANDROID_ARCH_ABI=x86_64" ^
  "-DANDROID_NDK=C:\\Users\\Al Rehman Computer\\AppData\\Local\\Android\\Sdk\\ndk\\27.1.12297006" ^
  "-DCMAKE_ANDROID_NDK=C:\\Users\\Al Rehman Computer\\AppData\\Local\\Android\\Sdk\\ndk\\27.1.12297006" ^
  "-DCMAKE_TOOLCHAIN_FILE=C:\\Users\\Al Rehman Computer\\AppData\\Local\\Android\\Sdk\\ndk\\27.1.12297006\\build\\cmake\\android.toolchain.cmake" ^
  "-DCMAKE_MAKE_PROGRAM=C:\\Users\\Al Rehman Computer\\AppData\\Local\\Android\\Sdk\\cmake\\3.22.1\\bin\\ninja.exe" ^
  "-DCMAKE_LIBRARY_OUTPUT_DIRECTORY=D:\\Pharmacy-App\\android\\app\\build\\intermediates\\cxx\\Debug\\67303y3n\\obj\\x86_64" ^
  "-DCMAKE_RUNTIME_OUTPUT_DIRECTORY=D:\\Pharmacy-App\\android\\app\\build\\intermediates\\cxx\\Debug\\67303y3n\\obj\\x86_64" ^
  "-DCMAKE_BUILD_TYPE=Debug" ^
  "-DCMAKE_FIND_ROOT_PATH=D:\\Pharmacy-App\\android\\app\\.cxx\\Debug\\67303y3n\\prefab\\x86_64\\prefab" ^
  "-BD:\\Pharmacy-App\\android\\app\\.cxx\\Debug\\67303y3n\\x86_64" ^
  -GNinja ^
  "-DCMAKE_OBJECT_PATH_MAX=180" ^
  "-DPROJECT_BUILD_DIR=D:\\Pharmacy-App\\android\\app\\build" ^
  "-DPROJECT_ROOT_DIR=D:\\Pharmacy-App\\android" ^
  "-DREACT_ANDROID_DIR=D:\\Pharmacy-App\\node_modules\\react-native\\ReactAndroid" ^
  "-DANDROID_STL=c++_shared" ^
  "-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON"
