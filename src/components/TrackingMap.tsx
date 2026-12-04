import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import WebView from 'react-native-webview';

import { colors, radii, shadows } from '../theme';

type Props = {
  riderLatitude: number | null | undefined;
  riderLongitude: number | null | undefined;
  storeLatitude: number | null | undefined;
  storeLongitude: number | null | undefined;
  riderName: string;
  gpsFresh: boolean;
};

function validCoordinates(lat: number | null | undefined, lng: number | null | undefined) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function TrackingMap({
  riderLatitude,
  riderLongitude,
  storeLatitude,
  storeLongitude,
  riderName,
  gpsFresh,
}: Props) {
  const hasRider = gpsFresh && validCoordinates(riderLatitude, riderLongitude);
  const hasStore = validCoordinates(storeLatitude, storeLongitude);

  const rider = hasRider ? [riderLatitude, riderLongitude] : null;
  const store = hasStore ? [storeLatitude, storeLongitude] : null;
  const center = rider || store || [30.3753, 69.3451];

  const html = `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
html, body, #map { height:100%; width:100%; margin:0; padding:0; background:#eef2f3; }
.status { position:absolute; z-index:1000; top:12px; left:12px; right:12px; padding:9px 12px; border-radius:12px; background:white; color:#243342; font:600 13px Arial,sans-serif; box-shadow:0 2px 8px #0002; }
</style>
</head>
<body>
<div id="map"></div>
<div class="status">${hasRider ? 'Rider GPS location' : 'Waiting for fresh rider GPS'}</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const map = L.map('map').setView(${JSON.stringify(center)}, ${hasRider || hasStore ? 14 : 5});
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);
const points = [];
${rider ? `const riderMarker = L.marker(${JSON.stringify(rider)}).addTo(map).bindPopup(${JSON.stringify(riderName)}); points.push(${JSON.stringify(rider)});` : ''}
${store ? `const storeMarker = L.marker(${JSON.stringify(store)}).addTo(map).bindPopup('Pharmacy / Store'); points.push(${JSON.stringify(store)});` : ''}
if (points.length > 1) {
  map.fitBounds(points, { padding: [35, 35] });
} else if (points.length === 1) {
  map.setView(points[0], 15);
}
</script>
</body>
</html>`;

  return (
    <View style={[styles.card, shadows.soft]}>
      <View style={styles.heading}>
        <Text style={styles.title}>Live location</Text>
        <Text style={[styles.status, hasRider ? styles.fresh : styles.waiting]}>
          {hasRider ? 'GPS updated' : 'GPS unavailable'}
        </Text>
      </View>
      <View style={styles.map}>
        <WebView
          originWhitelist={['*']}
          source={{ html }}
          javaScriptEnabled
          domStorageEnabled
          style={styles.webview}
          startInLoadingState
          renderLoading={() => (
            <View style={styles.loading}>
              <Text style={styles.loadingText}>Loading map...</Text>
            </View>
          )}
        />
      </View>
      <Text style={styles.caption}>
        {hasRider
          ? `Showing the latest GPS position reported by ${riderName}.`
          : 'The rider has not sent a fresh GPS position yet. The map will update when a new location is received.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.xl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  heading: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  status: { fontSize: 11, fontWeight: '700' },
  fresh: { color: '#16834A' },
  waiting: { color: colors.textSecondary },
  map: { height: 280, backgroundColor: '#eef2f3' },
  webview: { flex: 1, backgroundColor: 'transparent' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: colors.textSecondary },
  caption: { padding: 12, color: colors.textSecondary, fontSize: 12 },
});
