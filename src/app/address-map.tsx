import { router } from '@/navigation/router';
import type { RootStackParamList } from '@/navigation/types';
import { useRoute, type RouteProp } from '@react-navigation/native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WebView from 'react-native-webview';

import { ScreenHeader } from '@/components/ScreenHeader';
import { reverseGeocodeAddress } from '@/lib/api';
import { getDeviceLocation } from '@/lib/location';
import { setPendingAddressMapResult } from '@/lib/pendingAddressMap';
import { colors, radii, shadows, spacing } from '@/theme';

type MapMessage =
  | { type: 'ready' }
  | { type: 'coords'; latitude: number; longitude: number }
  | { type: 'error'; message: string };

function buildMapHtml(initialLat: number, initialLng: number) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin:0; padding:0; height:100%; width:100%; background:#EEEDE9; }
    .pin {
      position:absolute; left:50%; top:50%; transform:translate(-50%, -100%);
      z-index:1000; pointer-events:none; font-size:36px; line-height:1;
      filter: drop-shadow(0 2px 4px rgba(0,0,0,.35));
    }
    .hint {
      position:absolute; left:12px; right:12px; bottom:16px; z-index:1000;
      background:rgba(255,255,255,.92); border-radius:14px; padding:10px 12px;
      font:600 13px/1.3 -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif; color:#131315;
      text-align:center; box-shadow:0 6px 16px rgba(0,0,0,.08);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <div class="pin">📍</div>
  <div class="hint">Drag the map or tap to move the pin</div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      function post(payload) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      try {
        var map = L.map('map', { zoomControl: true, attributionControl: true })
          .setView([${initialLat}, ${initialLng}], 16);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap'
        }).addTo(map);
        function emit() {
          var c = map.getCenter();
          post({ type: 'coords', latitude: c.lat, longitude: c.lng });
        }
        map.on('moveend', emit);
        map.on('click', function (e) { map.setView(e.latlng, map.getZoom()); });
        post({ type: 'ready' });
        emit();
        window.setMapCenter = function (lat, lng) {
          map.setView([lat, lng], Math.max(map.getZoom(), 16));
        };
      } catch (err) {
        post({ type: 'error', message: String(err && err.message ? err.message : err) });
      }
    })();
  </script>
</body>
</html>`;
}

export default function AddressMapScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'AddressMap'>>();
  const webRef = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const paramLat = route.params?.latitude;
  const paramLng = route.params?.longitude;
  const hasParamCoords =
    paramLat != null &&
    paramLng != null &&
    Number.isFinite(paramLat) &&
    Number.isFinite(paramLng);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(
    hasParamCoords ? { latitude: paramLat!, longitude: paramLng! } : null,
  );
  const [preview, setPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(!hasParamCoords);
  const [error, setError] = useState('');
  const [mapReady, setMapReady] = useState(false);
  const reverseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleReverse = (latitude: number, longitude: number) => {
    if (reverseTimer.current) clearTimeout(reverseTimer.current);
    reverseTimer.current = setTimeout(() => {
      setLoading(true);
      setError('');
      void reverseGeocodeAddress(latitude, longitude)
        .then((place) => {
          setPreview(place?.displayName || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Could not reverse geocode');
          setPreview(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        })
        .finally(() => setLoading(false));
    }, 350);
  };

  useEffect(() => {
    if (hasParamCoords) {
      scheduleReverse(paramLat!, paramLng!);
      return;
    }
    let cancelled = false;
    setLocating(true);
    void getDeviceLocation()
      .then((position) => {
        if (cancelled) return;
        setCoords(position);
        scheduleReverse(position.latitude, position.longitude);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Could not get current location. Tap “Use current location” to retry.',
        );
      })
      .finally(() => {
        if (!cancelled) setLocating(false);
      });
    return () => {
      cancelled = true;
    };
    // Intentionally once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const html = useMemo(
    () => (coords ? buildMapHtml(coords.latitude, coords.longitude) : ''),
    [coords],
  );

  const onMessage = (event: { nativeEvent: { data: string } }) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as MapMessage;
      if (data.type === 'ready') {
        setMapReady(true);
        return;
      }
      if (data.type === 'error') {
        setError(data.message || 'Map failed to load');
        return;
      }
      if (data.type === 'coords') {
        setCoords({ latitude: data.latitude, longitude: data.longitude });
        scheduleReverse(data.latitude, data.longitude);
      }
    } catch {
      setError('Invalid map message');
    }
  };

  const useCurrentLocation = () => {
    setLocating(true);
    setError('');
    void getDeviceLocation()
      .then((position) => {
        setCoords(position);
        webRef.current?.injectJavaScript(
          `window.setMapCenter && window.setMapCenter(${position.latitude}, ${position.longitude}); true;`,
        );
        scheduleReverse(position.latitude, position.longitude);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not get current location');
      })
      .finally(() => setLocating(false));
  };

  const onConfirm = () => {
    if (!coords) {
      setError('Choose a location first (use current GPS or wait for the map).');
      return;
    }
    setLoading(true);
    void reverseGeocodeAddress(coords.latitude, coords.longitude)
      .then((place) => {
        setPendingAddressMapResult({
          latitude: coords.latitude,
          longitude: coords.longitude,
          street: place?.street ?? '',
          subCity: place?.subCity ?? '',
          city: place?.city ?? '',
          state: place?.state ?? '',
          country: place?.country ?? '',
          postalCode: place?.postalCode ?? '',
          line: place?.displayName ?? preview,
        });
        router.back();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not confirm location');
      })
      .finally(() => setLoading(false));
  };

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <ScreenHeader title="Choose on map" />
      <View style={styles.mapWrap}>
        {coords && html ? (
          React.createElement(WebView as unknown as React.ComponentType<Record<string, unknown>>, {
            ref: webRef,
            originWhitelist: ['*'],
            source: { html },
            onMessage,
            javaScriptEnabled: true,
            domStorageEnabled: true,
            setSupportMultipleWindows: false,
            style: styles.map,
            onError: () => setError('Map failed to load. Check your internet connection.'),
            onHttpError: () => setError('Map tiles failed to load.'),
            geolocationEnabled: true,
          })
        ) : (
          <View style={[styles.map, styles.mapOverlay]}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.overlayText}>
              {locating ? 'Getting your GPS location…' : 'Waiting for a real map location'}
            </Text>
          </View>
        )}
        {coords && !mapReady ? (
          <View style={styles.mapOverlay}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.overlayText}>Loading map…</Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.sheet, shadows.soft]}>
        <Text style={styles.kicker}>Selected location</Text>
        <Text style={styles.preview} numberOfLines={3}>
          {coords
            ? preview || `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
            : 'No location yet — use current GPS'}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.row}>
          <Pressable style={styles.secondary} onPress={useCurrentLocation} disabled={locating || loading}>
            <Text style={styles.secondaryText}>{locating ? 'Locating…' : 'Use current location'}</Text>
          </Pressable>
          <Pressable style={styles.primary} onPress={onConfirm} disabled={loading || !coords}>
            {loading ? (
              <ActivityIndicator color={colors.primaryContrast} />
            ) : (
              <Text style={styles.primaryText}>Use this pin</Text>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  mapWrap: { flex: 1, marginHorizontal: spacing.xl, borderRadius: radii.xl, overflow: 'hidden' },
  map: { flex: 1, backgroundColor: colors.backgroundAlt },
  mapOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(238,237,233,0.72)',
    gap: 8,
  },
  overlayText: { color: colors.textSecondary, fontWeight: '600' },
  sheet: {
    marginTop: spacing.md,
    marginHorizontal: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: 8,
  },
  kicker: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  preview: { color: colors.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 8, marginTop: 4 },
  secondary: {
    flex: 1,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryText: { color: colors.accentDark, fontWeight: '700', fontSize: 13, textAlign: 'center' },
  primary: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryText: { color: colors.primaryContrast, fontWeight: '700' },
});
