import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';

export type DeviceCoords = {
  latitude: number;
  longitude: number;
};

export async function requestLocationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const fine = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    {
      title: 'Location permission',
      message: 'Hera needs your location for delivery address and live rider tracking.',
      buttonPositive: 'Allow',
      buttonNegative: 'Deny',
    },
  );
  if (fine === PermissionsAndroid.RESULTS.GRANTED) return true;
  const coarse = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
  );
  return coarse === PermissionsAndroid.RESULTS.GRANTED;
}

function mapGeoError(error: { code: number; message?: string }) {
  if (error.code === 1) return new Error('Location permission denied');
  if (error.code === 2) return new Error('GPS is disabled. Turn on location services and try again.');
  if (error.code === 3) return new Error('Timed out waiting for GPS. Try again outdoors.');
  return new Error(error.message || 'Could not get current location');
}

export function getCurrentPosition(
  timeoutMs = 15000,
  maximumAge = 10000,
  enableHighAccuracy = true,
): Promise<DeviceCoords> {
  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (error) => reject(mapGeoError(error)),
      {
        enableHighAccuracy,
        timeout: timeoutMs,
        maximumAge,
      },
    );
  });
}

export async function getDeviceLocation(options?: {
  forceFresh?: boolean;
  timeoutMs?: number;
}): Promise<DeviceCoords> {
  const allowed = await requestLocationPermission();
  if (!allowed) {
    throw new Error('Location permission denied');
  }
  const maximumAge = options?.forceFresh ? 0 : 10000;
  const timeoutMs = options?.timeoutMs ?? (options?.forceFresh ? 12000 : 15000);
  try {
    return await getCurrentPosition(timeoutMs, maximumAge, true);
  } catch (err) {
    // Manual refresh: fall back to network/coarse location if GPS fix is slow indoors.
    if (options?.forceFresh && err instanceof Error && err.message.includes('Timed out')) {
      return getCurrentPosition(8000, 5000, false);
    }
    throw err;
  }
}
