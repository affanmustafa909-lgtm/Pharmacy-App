import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';

import App from './App';
import { name as appName } from './app.json';
import {
  registerFcmBackgroundHandler,
  registerNotifeeBackgroundHandler,
} from './src/lib/pushNotifications';

// Register before the React tree mounts (required for background/terminated FCM + Notifee taps).
// Firebase is optional without google-services.json — never block AppRegistry on push setup.
try {
  registerFcmBackgroundHandler();
} catch (error) {
  console.warn('[push] FCM background handler skipped:', error);
}
try {
  registerNotifeeBackgroundHandler();
} catch (error) {
  console.warn('[push] Notifee background handler skipped:', error);
}

AppRegistry.registerComponent(appName, () => App);
