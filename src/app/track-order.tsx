import { router } from '@/navigation/router';
import type { RootStackParamList } from '@/navigation/types';
import { useRoute, type RouteProp } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WebView from 'react-native-webview';

import { GlassCard } from '@/components/glass';
import { OrderTimeline } from '@/components/OrderTimeline';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { loadOrderTracking, type OrderTrackingPayload } from '@/lib/api';
import { formatLocationAge, hasPharmacyMapCoords } from '@/lib/customerCleanup';
import { buildTrackingSteps } from '@/lib/trackSteps';
import { colors, radii, spacing, typography } from '@/theme';

const POLL_MS = 8000;

function buildMapHtml(tracking: OrderTrackingPayload) {
  const storeHasCoords = hasPharmacyMapCoords(tracking.store);
  const storeLat = tracking.store.latitude;
  const storeLng = tracking.store.longitude;
  const freshness =
    tracking.rider?.freshness ||
    (tracking.rider?.stale
      ? 'stale'
      : tracking.rider?.latitude != null
        ? 'fresh'
        : 'unavailable');
  // Fresh coords only — never plot stale points as a live rider marker.
  const riderLat = freshness === 'fresh' ? tracking.rider?.latitude : null;
  const riderLng = freshness === 'fresh' ? tracking.rider?.longitude : null;
  const hasRider = riderLat != null && riderLng != null;
  // Real destination GPS from backend only — never invent defaults.
  const destLat =
    tracking.destination?.available === true &&
    typeof tracking.destination.latitude === 'number' &&
    typeof tracking.destination.longitude === 'number'
      ? tracking.destination.latitude
      : null;
  const destLng =
    tracking.destination?.available === true &&
    typeof tracking.destination.latitude === 'number' &&
    typeof tracking.destination.longitude === 'number'
      ? tracking.destination.longitude
      : null;
  const hasDestination = destLat != null && destLng != null;
  if (!storeHasCoords && !hasRider && !hasDestination) {
    return '';
  }
  const centerLat = hasRider ? riderLat : hasDestination ? destLat : storeLat;
  const centerLng = hasRider ? riderLng : hasDestination ? destLng : storeLng;
  const destLabel = tracking.addressLine?.trim() || 'Delivery destination';
  return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>html,body,#map{margin:0;padding:0;height:100%;width:100%;background:#EEEDE9}</style>
</head><body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function(){
  var map=L.map('map',{zoomControl:true}).setView([${centerLat},${centerLng}],14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19}).addTo(map);
  var bounds=[];
  ${
    storeHasCoords
      ? `var store=[${storeLat},${storeLng}];
  L.marker(store).addTo(map).bindPopup(${JSON.stringify(tracking.store.name || 'Pharmacy')});
  bounds.push(store);`
      : ''
  }
  ${
    hasRider
      ? `var rider=[${riderLat},${riderLng}];
  L.circleMarker(rider,{radius:9,color:'#0F766E',fillColor:'#14B8A6',fillOpacity:1,weight:2}).addTo(map).bindPopup(${JSON.stringify('Rider')});
  bounds.push(rider);`
      : ''
  }
  ${
    hasDestination
      ? `var dest=[${destLat},${destLng}];
  L.circleMarker(dest,{radius:8,color:'#9A3412',fillColor:'#EA580C',fillOpacity:1,weight:2}).addTo(map).bindPopup(${JSON.stringify(destLabel)});
  bounds.push(dest);`
      : ''
  }
  if (bounds.length > 1) map.fitBounds(L.latLngBounds(bounds).pad(0.35));
  else if (bounds.length === 1) map.setView(bounds[0], 14);
})();
</script>
</body></html>`;
}

export default function TrackOrderScreen() {
  const insets = useSafeAreaInsets();
  const { lastOrder } = useApp();
  const route = useRoute<RouteProp<RootStackParamList, 'TrackOrder'>>();
  const orderNumber = route.params?.orderNumber || route.params?.orderId || lastOrder?.id || '';

  const [tracking, setTracking] = useState<OrderTrackingPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!orderNumber) {
      setError('No order selected to track.');
      setLoading(false);
      return;
    }
    try {
      const next = await loadOrderTracking(orderNumber);
      setTracking(next);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load tracking');
    } finally {
      setLoading(false);
    }
  }, [orderNumber]);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => {
      void refresh();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const steps = useMemo(
    () =>
      buildTrackingSteps(
        tracking?.status || 'placed',
        tracking?.assignmentStatus,
        tracking?.activities,
        tracking?.createdAt,
        tracking?.deliveredAt,
      ),
    [tracking],
  );
  const activeIndex = Math.max(0, steps.findIndex((step) => !step.completed));
  const freshness =
    tracking?.rider?.freshness ||
    (tracking?.rider
      ? tracking.rider.stale
        ? tracking.rider.latitude != null
          ? 'stale'
          : 'unavailable'
        : tracking.rider.latitude != null
          ? 'fresh'
          : 'unavailable'
      : 'unavailable');
  const ageLabel = formatLocationAge(tracking?.rider?.ageMs);
  const etaLabel =
    tracking?.status === 'delivered'
      ? 'Delivered'
      : tracking?.status === 'cancelled'
        ? 'Order cancelled'
        : !tracking?.rider
          ? 'Waiting for Admin to assign a rider'
          : freshness === 'fresh'
            ? 'Live rider location'
            : freshness === 'stale'
              ? 'Rider location is stale'
              : 'Rider GPS unavailable';

  const storeHasCoords = tracking ? hasPharmacyMapCoords(tracking.store) : false;
  const hasLiveRiderCoords =
    freshness === 'fresh' &&
    tracking?.rider?.latitude != null &&
    tracking?.rider?.longitude != null;
  const hasDestinationCoords =
    tracking?.destination?.available === true &&
    typeof tracking.destination.latitude === 'number' &&
    typeof tracking.destination.longitude === 'number';
  const mapHtml = tracking ? buildMapHtml(tracking) : '';
  const canShowMap = Boolean(mapHtml);
  const riderAssigned = Boolean(tracking?.rider);

  const onChat = () => {
    if (!orderNumber) return;
    if (!riderAssigned) {
      Alert.alert('No rider yet', 'Chat opens after a rider is assigned to this order.');
      return;
    }
    router.push(`/order-chat?orderNumber=${encodeURIComponent(orderNumber)}`);
  };

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <ScreenHeader title="Track Order" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.duration(320)}>
          <GlassCard padded={false} intensity="strong" style={styles.mapCard}>
          {tracking && canShowMap ? (
            <WebView
              key={`map-${tracking.rider?.latitude ?? 'x'}-${tracking.rider?.longitude ?? 'y'}-${tracking.rider?.recordedAt ?? '0'}-${storeHasCoords}-${hasDestinationCoords ? `${tracking.destination?.latitude},${tracking.destination?.longitude}` : 'nodest'}`}
              originWhitelist={['*']}
              source={{ html: mapHtml }}
              style={styles.map}
              javaScriptEnabled
              domStorageEnabled
            />
          ) : (
            <View style={[styles.map, styles.mapPlaceholder]}>
              <Text style={styles.placeholderText}>
                {loading
                  ? 'Loading map…'
                  : error ||
                    (!storeHasCoords && !hasLiveRiderCoords && !hasDestinationCoords
                      ? freshness === 'stale'
                        ? 'Rider location is stale, so it is not shown as live on the map.'
                        : 'Pharmacy map location unavailable. Rider GPS will appear here when fresh.'
                      : 'No tracking data')}
              </Text>
              {error && !tracking ? (
                <PrimaryButton
                  label="Try again"
                  onPress={() => {
                    setLoading(true);
                    void refresh();
                  }}
                  style={{ marginTop: 16, alignSelf: 'stretch' }}
                />
              ) : null}
            </View>
          )}
          {!storeHasCoords && tracking ? (
            <Text style={styles.unavailable}>Pharmacy coordinates are not set for this store.</Text>
          ) : null}

          {tracking?.addressLine ? (
            <View style={styles.addressBlock}>
              <Text style={styles.addressLabel}>Deliver to</Text>
              <Text style={styles.addressLine}>{tracking.addressLine}</Text>
              {tracking.recipientName ? (
                <Text style={styles.addressMeta}>{tracking.recipientName}</Text>
              ) : null}
            </View>
          ) : null}

          <View style={styles.riderBar}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>R</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.riderName}>
                {riderAssigned ? 'Hera Rider assigned' : 'Rider not assigned yet'}
              </Text>
              <Text style={styles.riderEta}>{etaLabel}</Text>
              {riderAssigned ? (
                <Text style={styles.stale}>
                  GPS status: {freshness}
                  {ageLabel ? ` · updated ${ageLabel}` : ''}
                </Text>
              ) : (
                <Text style={styles.waiting}>
                  You will see rider details here after Admin assigns a delivery rider.
                </Text>
              )}
              {freshness === 'stale' ? (
                <Text style={styles.stale}>Stale coordinates are not treated as live tracking.</Text>
              ) : null}
              {freshness === 'unavailable' && tracking?.rider ? (
                <Text style={styles.stale}>No usable rider location yet.</Text>
              ) : null}
            </View>
          </View>
          <View style={styles.actionRow}>
            <PrimaryButton
              label="Message rider"
              variant="outline"
              onPress={onChat}
              disabled={!riderAssigned || !orderNumber}
              style={{ flex: 1 }}
            />
          </View>
          </GlassCard>
        </Animated.View>

        {error && tracking ? <Text style={styles.error}>{error}</Text> : null}

        {tracking?.marketplace && tracking.marketplace.subOrders.length > 1 ? (
          <GlassCard intensity="soft" style={styles.progressCard}>
            <Text style={styles.progressTitle}>Marketplace order</Text>
            {tracking.marketplace.progress ? (
              <Text style={styles.progressLine}>
                {tracking.marketplace.progress.delivered} of {tracking.marketplace.progress.total} parcels delivered
                {' · '}{tracking.marketplace.progress.status.replace(/_/g, ' ')}
              </Text>
            ) : null}
            {tracking.marketplace.subOrders.map((sub) => (
              <Text key={sub.orderNumber} style={styles.progressLine}
                onPress={() => {
                  if (sub.orderNumber !== orderNumber) router.push(`/track-order?orderNumber=${encodeURIComponent(sub.orderNumber)}`);
                }}>
                {sub.storeName} · {sub.orderNumber} · {sub.status.replace(/_/g, ' ')}
              </Text>
            ))}
          </GlassCard>
        ) : null}

        {tracking ? (
          <GlassCard intensity="soft" style={styles.progressCard}>
            <Text style={styles.progressTitle}>
              {tracking.marketplace && tracking.marketplace.subOrders.length > 1 ? 'Pharmacy order progress' : 'Live progress'}
            </Text>
            <Text style={styles.progressLine}>
              Status: {tracking.status.replace(/_/g, ' ')}
              {tracking.assignmentStatus === 'unassigned'
                ? ' · Rider not assigned yet'
                : ''}
            </Text>
            <Text style={styles.progressLine}>
              Pickup: {tracking.store?.name || 'Pharmacy'}
              {storeHasCoords ? ' · map pin shown' : ' · pharmacy coordinates unavailable'}
            </Text>
            <Text style={styles.progressLine}>
              Delivery: {tracking.addressLine || 'Address on file'}
              {hasDestinationCoords
                ? ' · destination pin shown'
                : ' · destination coordinates unavailable (address shown as text only)'}
            </Text>
            <Text style={styles.progressLine}>
              GPS:{' '}
              {!tracking.rider
                ? 'Waiting for assignment'
                : freshness === 'fresh'
                  ? `Live${ageLabel ? ` · updated ${ageLabel}` : ''}`
                  : freshness === 'stale'
                    ? `Stale${ageLabel ? ` · last update ${ageLabel}` : ''} — not shown as live`
                    : 'Unavailable'}
            </Text>
          </GlassCard>
        ) : null}

        <Text style={styles.sectionTitle}>Delivery status</Text>
        <Animated.View entering={FadeInDown.delay(80).duration(320)}>
          <GlassCard intensity="soft" style={styles.timelineCard}>
            <OrderTimeline steps={steps} activeIndex={Math.min(activeIndex, steps.length - 1)} />
          </GlassCard>
        </Animated.View>
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton label="Back to Home" variant="outline" onPress={() => router.replace('/')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: spacing.xl, gap: spacing.lg, paddingBottom: 16 },
  mapCard: { overflow: 'hidden' },
  timelineCard: {
    paddingVertical: spacing.md,
  },
  progressCard: {
    padding: spacing.lg,
    gap: 6,
  },
  progressTitle: { ...typography.subtitle, fontWeight: '700' },
  progressLine: { ...typography.caption, color: colors.textSecondary, lineHeight: 18 },
  map: { height: 280, backgroundColor: '#E8E2D6' },
  mapPlaceholder: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  placeholderText: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  unavailable: {
    ...typography.caption,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    paddingTop: 8,
  },
  addressBlock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: 2,
  },
  addressLabel: { ...typography.caption, color: colors.textMuted, fontWeight: '700' },
  addressLine: { ...typography.body, color: colors.text, fontWeight: '600' },
  addressMeta: { ...typography.caption, color: colors.textSecondary },
  riderBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: spacing.lg,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: 48, height: 48 },
  avatarText: { fontWeight: '800', color: colors.accentDark, fontSize: 18 },
  riderName: { ...typography.subtitle, fontWeight: '700' },
  riderMeta: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  riderEta: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  waiting: { ...typography.caption, color: colors.textSecondary, marginTop: 4, lineHeight: 18 },
  stale: { ...typography.caption, color: colors.danger, marginTop: 4 },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  sectionTitle: { ...typography.subtitle, fontWeight: '700' },
  error: { ...typography.caption, color: colors.danger },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
});
