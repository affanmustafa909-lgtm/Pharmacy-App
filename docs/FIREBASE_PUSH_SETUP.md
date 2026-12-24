# Hera Customer App — Firebase Cloud Messaging setup

## Current state (client)

- Android package / `applicationId`: `com.hera.pharmacy`
- `android/app/google-services.json` must exist locally (gitignored). Package inside the file must be `com.hera.pharmacy`.
- Installed (same major versions as Rider App):
  - `@react-native-firebase/app` ^27.2.0
  - `@react-native-firebase/messaging` ^27.2.0
  - `@notifee/react-native` ^9.1.8
- Notifee channel: `hera_customer_orders_v1`
- Gradle applies `com.google.gms.google-services` only when `google-services.json` is present
- Client wiring:
  - Token register: `POST /notifications/push-token` `{ token, platform? }`
  - Token clear on logout: `DELETE /notifications/push-token` `{ token? }` (omit token to clear all for this customer)
  - Token refresh listener (dedupes identical tokens)
  - Foreground: FCM `onMessage` → Notifee banner
  - Background/terminated: system tray + `setBackgroundMessageHandler` for data-only
  - Tap → existing Activity Center destinations (`/track-order`, `/orders`, `/notifications`, etc.)
- In-app notification inbox (`/notifications`) remains the primary Activity Center — FCM is a delivery channel, not a second system

## Manual Firebase Console steps (required once)

1. Open the company Firebase project (same project used for Rider / backend FCM: `hera-pharmacy`).
2. Add an **Android** app with package name **`com.hera.pharmacy`** (Customer is a different package from Rider `com.hera.rider`).
3. Download `google-services.json` → place at `Pharmacy-App/android/app/google-services.json`.
4. Rebuild the Customer debug/release APK (native Firebase modules require a native rebuild).

Do **not** copy Rider’s `google-services.json` — it is registered only for `com.hera.rider` and will not enable Customer FCM.

Never put Firebase **service-account** private keys in the mobile app. Backend already uses `FIREBASE_SERVICE_ACCOUNT_JSON` / `GOOGLE_APPLICATION_CREDENTIALS`.

## Backend contract

- `POST /notifications/push-token` — authenticated customer; upserts `CustomerDeviceToken`
- `DELETE /notifications/push-token` — removes one token or all tokens for the customer
- Inbox write always happens via existing `/notifications/mine`
- Remote FCM send is best-effort via existing `sendCustomerPush` when credentials are configured on the API host

## Physical-device test plan

1. Place `google-services.json` for `com.hera.pharmacy` and rebuild/install a **new** APK.
2. Sign in as a customer; allow notification permission.
3. Confirm token registration succeeds (no “Firebase not configured” reason from push status).
4. Foreground / background / terminated delivery requires backend service-account credentials — inbox rows still appear without them.

## Without google-services.json

The app still builds and runs. Push registration soft-fails; Activity Center / inbox continue to work.
