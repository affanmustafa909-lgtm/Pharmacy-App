import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import React, { useCallback, useRef, useState } from 'react';
import {
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WebView from 'react-native-webview';

const CompatibleWebView = WebView as unknown as React.ComponentClass<any>;

import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { isAddressComplete, missingAddressFields } from '@/lib/addressComplete';
import { isWithinPakistan } from '@/lib/pakistanBoundary';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radii, shadows, spacing } from '@/theme';
import type { Address } from '@/types';

const OPEN_STREET_MAP_HTML = `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
  <style>
    html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; }
    body { overflow: hidden; }
    .center-pin {
      position: absolute; z-index: 1000;
      left: 50%; top: 50%;
      width: 26px; height: 26px;
      margin-left: -13px; margin-top: -26px;
      pointer-events: none;
      background: #dc2626;
      border: 3px solid white;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      box-shadow: 0 2px 6px rgba(0,0,0,.4);
    }
    .leaflet-control-attribution { font-size: 9px !important; }
  </style>
</head>
<body>
  <div id="map"></div>
  <div class="center-pin"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const map = L.map('map', { zoomControl: true }).setView([30.3753, 69.3451], 5);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    function sendCenter() {
      const center = map.getCenter();
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          lat: center.lat,
          lng: center.lng
        }));
      }
    }

    map.on('moveend', sendCenter);

    window.setMapCenter = function(lat, lng, zoom) {
      map.setView([lat, lng], zoom || 16, { animate: false });
    };

    setTimeout(() => map.invalidateSize(), 300);
  </script>
</body>
</html>
`;

type FormState = {
  label: string;
  recipientName: string;
  phone: string;
  houseNo: string;
  street: string;
  area: string;
  city: string;
  state: string;
  landmark: string;
  deliveryInstructions: string;
  lat: number | null;
  lng: number | null;
  country: string;
  locationConfirmed: boolean;
};

const PAKISTAN_REGIONS = [
  'Punjab',
  'Sindh',
  'Khyber Pakhtunkhwa',
  'Balochistan',
  'Islamabad Capital Territory',
  'Gilgit-Baltistan',
  'Azad Jammu & Kashmir',
] as const;

function isPakistanCountry(country: string) {
  return ['pk', 'pak', 'pakistan'].includes(country.trim().toLowerCase());
}

function normalizePakistanRegion(value: string) {
  const normalized = value.trim().toLowerCase();
  return PAKISTAN_REGIONS.find((region) => region.toLowerCase() === normalized) ?? null;
}

function phoneDigitsOk(phone: string) {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0092')) digits = digits.slice(4);
  else if (digits.startsWith('92')) digits = digits.slice(2);
  if (/^3\d{9}$/.test(digits)) digits = `0${digits}`;
  return /^03\d{9}$/.test(digits);
}

const emptyForm = (name = '', phone = ''): FormState => ({
  label: 'Home',
  recipientName: name,
  phone,
  houseNo: '',
  street: '',
  area: '',
  city: '',
  state: '',
  landmark: '',
  deliveryInstructions: '',
  lat: null,
  lng: null,
  country: 'Pakistan',
  locationConfirmed: false,
});

function formFromAddress(item: Address, fallbackName = '', fallbackPhone = ''): FormState {
  const country = item.country ?? '';
  const isPakistan = isPakistanCountry(country);

  return {
    label: item.label || 'Home',
    recipientName: item.recipientName || fallbackName,
    phone: item.phone || fallbackPhone,
    houseNo: item.houseNo || '',
    street: item.street || '',
    area: item.area || '',
    city: item.city || '',
    state: item.state ?? '',
    landmark: item.landmark ?? '',
    deliveryInstructions: item.deliveryInstructions ?? '',
    lat: item.lat ?? null,
    lng: item.lng ?? null,
    country,
    locationConfirmed: isPakistan && item.lat != null && item.lng != null,
  };
}
export default function AddressesScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'Addresses'>>();
  const completeId = route.params?.completeId;
  const {
    addresses,
    selectedAddressId,
    setSelectedAddressId,
    refreshAddresses,
    addAddress,
    editAddress,
    removeAddress,
    user,
  } = useApp();
  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [form, setForm] = useState<FormState>(emptyForm(user?.name ?? '', user?.phone ?? ''));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locationNote, setLocationNote] = useState('');
  const mapRef = useRef<any>(null);

  const openComplete = useCallback(
    (item: Address) => {
      setEditingId(item.id);
      setCompleting(true);
      setForm(formFromAddress(item, user?.name ?? '', user?.phone ?? ''));
      setError(
        missingAddressFields(item).length
          ? `Complete missing: ${missingAddressFields(item).join(', ')}.`
          : '',
      );
      setLocationNote('');
      setMode('form');
    },
    [user?.name, user?.phone],
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void refreshAddresses()
        .then((list) => {
          if (!active) return;
          if (completeId) {
            const target = list.find((row) => row.id === completeId);
            if (target && !isAddressComplete(target)) {
              openComplete(target);
              return;
            }
            if (target) {
              setSelectedAddressId(target.id);
              router.back();
              return;
            }
          }
          setMode('list');
          setEditingId(null);
          setCompleting(false);
          setError('');
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [refreshAddresses, completeId, openComplete, setSelectedAddressId]),
  );

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
      ...(key === 'houseNo' || key === 'street' || key === 'area' || key === 'city' || key === 'state'
        ? { lat: null, lng: null, locationConfirmed: false }
        : key === 'lat' || key === 'lng'
          ? { locationConfirmed: false }
          : null),
    }));
  };

  const handleMapMessage = (event: { nativeEvent: { data: string } }) => {
    try {
      const point = JSON.parse(event.nativeEvent.data) as { lat?: unknown; lng?: unknown };

      if (typeof point.lat !== 'number' || typeof point.lng !== 'number') return;

      if (!isWithinPakistan(point.lat, point.lng)) {
        setLocationNote('This pin is outside Pakistan. Move the map back inside Pakistan.');

        if (form.lat != null && form.lng != null) {
          mapRef.current?.injectJavaScript(
            'window.setMapCenter(' + form.lat + ',' + form.lng + ',16); true;',
          );
        }
        return;
      }

      setForm((prev) => ({
        ...prev,
        lat: point.lat as number,
        lng: point.lng as number,
        locationConfirmed: false,
      }));
      setLocationNote('Pin updated. Check the map position and confirm your written address.');
    } catch {
      setLocationNote('Could not read the selected map location. Please move the map again.');
    }
  };

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm(user?.name ?? '', user?.phone ?? ''));
    setError('');
    setLocationNote('');
    setMode('form');
  };

  const openEdit = (id: string) => {
    const item = addresses.find((row) => row.id === id);
    if (!item) return;
    setCompleting(false);
    setEditingId(item.id);
    setForm(formFromAddress(item, user?.name ?? '', user?.phone ?? ''));
    setError('');
    setLocationNote('');
    setMode('form');
  };

  const selectOrComplete = (item: Address) => {
    if (!isAddressComplete(item)) {
      openComplete(item);
      return;
    }
    setSelectedAddressId(item.id);
    router.back();
  };

  const useCurrentLocation = async () => {
    setLocationNote('');
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Delivery location',
            message: 'Hera uses your location to place the map pin near your address.',
            buttonPositive: 'Allow',
            buttonNegative: 'Not now',
          },
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          setLocationNote('Location permission denied. Enter the address and place a pin manually, or type the full address.');
          return;
        }
      }
      const geo = (
        globalThis as {
          navigator?: {
            geolocation?: {
              getCurrentPosition: (
                success: (pos: { coords: { latitude: number; longitude: number } }) => void,
                error?: () => void,
                options?: { enableHighAccuracy?: boolean; timeout?: number },
              ) => void;
            };
          };
        }
      ).navigator?.geolocation;
      if (!geo) {
        setLocationNote('Location services are unavailable on this build. Enter the address manually and confirm it.');
        return;
      }
      geo.getCurrentPosition(
        (pos: { coords: { latitude: number; longitude: number } }) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;

          if (!isWithinPakistan(lat, lng)) {
            setLocationNote('Your GPS location is outside Pakistan. Please select a location inside Pakistan.');
            return;
          }

          // GPS sets only the pin; it does not auto-fill address text.
          setForm((prev) => ({ ...prev, lat, lng, locationConfirmed: false }));
          mapRef.current?.injectJavaScript(
            'window.setMapCenter(' + lat + ',' + lng + ',16); true;',
          );
          setLocationNote('Pin placed from current location. Move the map if needed, then confirm your address.');
        },
        () => setLocationNote('Could not read GPS. Enter the address manually and confirm it.'),
        { enableHighAccuracy: true, timeout: 10000 },
      );
    } catch {
      setLocationNote('Could not read GPS. Enter the address manually and confirm it.');
    }
  };

  const onSave = () => {
    if (
      !form.label.trim() ||
      !form.recipientName.trim() ||
      !form.phone.trim() ||
      !form.houseNo.trim() ||
      !form.street.trim() ||
      !form.area.trim() ||
      !form.city.trim()
    ) {
      setError('Fill recipient name, phone, house/flat, street, area, and city.');
      return;
    }
    if (!isPakistanCountry(form.country)) {
      setError('This saved address is outside Pakistan. Convert it to a Pakistani address before saving.');
      return;
    }
    if (!normalizePakistanRegion(form.state)) {
      setError('Select a valid Pakistani province or region.');
      return;
    }
    if (!phoneDigitsOk(form.phone)) {
      setError('Enter a valid Pakistani mobile number, e.g. 03001234567 or +923001234567.');
      return;
    }
    if (form.lat == null || form.lng == null) {
      setError('Set a map pin using GPS or the map, then confirm it.');
      return;
    }
    if (!isWithinPakistan(form.lat, form.lng)) {
      setError('The selected map pin is outside Pakistan. Move it inside Pakistan before saving.');
      return;
    }
    if (!form.locationConfirmed) {
      setError('Confirm the pin and written address before saving.');
      return;
    }
    setBusy(true);
    setError('');
    const payload = {
      label: form.label.trim(),
      recipientName: form.recipientName.trim(),
      phone: form.phone.trim(),
      houseNo: form.houseNo.trim(),
      street: form.street.trim(),
      area: form.area.trim(),
      city: form.city.trim(),
      state: normalizePakistanRegion(form.state)!,
      country: 'Pakistan',
      landmark: form.landmark.trim(),
      deliveryInstructions: form.deliveryInstructions.trim(),
      lat: form.lat,
      lng: form.lng,
      isDefault: true,
    };
    const action = editingId ? editAddress(editingId, payload) : addAddress(payload);
    void action
      .then((saved) => {
        setSelectedAddressId(saved.id);
        setEditingId(null);
        setCompleting(false);
        setMode('list');
        setForm(emptyForm(user?.name ?? '', user?.phone ?? ''));
        router.back();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not save address');
      })
      .finally(() => setBusy(false));
  };

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <ScreenHeader
        title={
          mode === 'form'
            ? completing
              ? 'Complete address'
              : editingId
                ? 'Edit address'
                : 'Add address'
            : 'Addresses'
        }
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {mode === 'list' ? (
          <>
            <Text style={styles.section}>Saved addresses</Text>
            {addresses.length === 0 ? (
              <Text style={styles.empty}>No saved address yet. Add one to continue checkout.</Text>
            ) : (
              addresses.map((item) => {
                const selected = item.id === selectedAddressId;
                const complete = isAddressComplete(item);
                return (
                  <View key={item.id} style={[styles.card, shadows.soft, selected && styles.cardSelected]}>
                    <Pressable style={styles.cardMain} onPress={() => selectOrComplete(item)}>
                      <View style={styles.homeIcon}>
                        <Ionicons name="home" size={16} color={colors.accentDark} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>
                          {item.label}
                          {item.isDefault ? ' Â· Default' : ''}
                          {!complete ? ' Â· Incomplete' : ''}
                        </Text>
                        <Text style={styles.cardMeta}>
                          {item.recipientName ? `${item.recipientName} Â· ` : ''}
                          {item.phone || ''}
                        </Text>
                        <Text style={styles.cardMeta}>{item.line}</Text>
                        {!complete ? (
                          <Text style={styles.warnMeta}>
                            Missing {missingAddressFields(item).join(', ')} â€” tap to complete
                          </Text>
                        ) : null}
                      </View>
                      {selected && complete ? (
                        <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
                      ) : null}
                    </Pressable>
                    <View style={styles.cardActions}>
                      <Pressable hitSlop={8} onPress={() => (complete ? openEdit(item.id) : openComplete(item))}>
                        <Text style={styles.editLink}>{complete ? 'Edit' : 'Complete'}</Text>
                      </Pressable>
                      {!item.isDefault ? (
                        <Pressable
                          hitSlop={8}
                          onPress={() => {
                            void editAddress(item.id, {
                              label: item.label,
                              recipientName: item.recipientName,
                              phone: item.phone,
                              houseNo: item.houseNo,
                              street: item.street,
                              area: item.area,
                              city: item.city,
                              landmark: item.landmark,
                              deliveryInstructions: item.deliveryInstructions,
                              lat: item.lat,
                              lng: item.lng,
                              isDefault: true,
                            }).catch((err: unknown) => {
                              setError(err instanceof Error ? err.message : 'Could not set default');
                            });
                          }}
                        >
                          <Text style={styles.editLink}>Set default</Text>
                        </Pressable>
                      ) : null}
                      <Pressable hitSlop={8} onPress={() => selectOrComplete(item)}>
                        <Text style={styles.editLink}>{complete ? 'Use for checkout' : 'Complete for checkout'}</Text>
                      </Pressable>
                      <Pressable
                        hitSlop={8}
                        onPress={() => {
                          void removeAddress(item.id).catch((err: unknown) => {
                            setError(err instanceof Error ? err.message : 'Could not delete address');
                          });
                        }}
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <PrimaryButton label="Add address" onPress={openAdd} style={styles.locationBtn} />
          </>
        ) : (
          <>
            <Pressable
              onPress={() => {
                setMode('list');
                setEditingId(null);
                setError('');
              }}
            >
              <Text style={styles.editLink}>â† Back to saved addresses</Text>
            </Pressable>

            <Text style={styles.section}>Delivery country</Text>
            {isPakistanCountry(form.country) ? (
              <View style={styles.countryRow}>
                <Text style={styles.countryText}>Pakistan</Text>
              </View>
            ) : (
              <View style={styles.field}>
                <Text style={styles.hint}>
                  This saved address is recorded as: {form.country || 'Unknown country'}. Its original details are preserved until you convert it.
                </Text>
                <Pressable
                  style={[styles.countryChip, styles.countryOn]}
                  onPress={() => {
                    setForm((prev) => ({
                      ...prev,
                      country: 'Pakistan',
                      state: '',
                      lat: null,
                      lng: null,
                      locationConfirmed: false,
                    }));
                    setLocationNote('Address converted to Pakistan. Select a region and place a new pin inside Pakistan.');
                    setError('');
                  }}
                >
                  <Text style={styles.countryText}>Convert to Pakistan</Text>
                </Pressable>
              </View>
            )}

            {isPakistanCountry(form.country) ? (
              <>
                <Text style={styles.section}>Province / region</Text>
                <View style={styles.countryRow}>
                  {PAKISTAN_REGIONS.map((region) => (
                    <Pressable
                      key={region}
                      onPress={() => setField('state', region)}
                      style={[styles.countryChip, form.state === region && styles.countryOn]}
                    >
                      <Text style={styles.countryText}>{region}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            <PrimaryButton label="Use Current Location" onPress={() => void useCurrentLocation()} style={styles.locationBtn} />
            <PrimaryButton
              label="Open map and place pin manually"
              variant="outline"
              onPress={() => {
                const seed = { lat: 30.3753, lng: 69.3451 };
                setForm((prev) => ({
                  ...prev,
                  lat: prev.lat ?? seed.lat,
                  lng: prev.lng ?? seed.lng,
                  locationConfirmed: false,
                }));
                setLocationNote('Move the map until the center pin is on your delivery address.');
              }}
            />
            {locationNote ? <Text style={styles.hint}>{locationNote}</Text> : null}
            {form.lat == null || form.lng == null ? (
              <Text style={styles.hint}>
                Allow location or open the map to place a pin inside Pakistan.
              </Text>
            ) : null}
            {form.lat != null && form.lng != null ? (
              <View style={styles.mapWrap}>
                <CompatibleWebView
                  ref={mapRef}
                  source={{ html: OPEN_STREET_MAP_HTML }}
                  style={styles.mapWebView}
                  javaScriptEnabled
                  domStorageEnabled
                  originWhitelist={['*']}
                  scrollEnabled={false}
                  onMessage={handleMapMessage}
                  onLoadEnd={() => {
                    if (form.lat != null && form.lng != null) {
                      mapRef.current?.injectJavaScript(
                        'window.setMapCenter(' + form.lat + ',' + form.lng + ',16); true;',
                      );
                    }
                  }}
                />
                <Text style={styles.mapHint}>
                  Move the map. The center pin marks your delivery location.
                </Text>
              </View>
            ) : null}

            {(
              [
                ['label', 'Label', 'Home'],
                ['recipientName', 'Recipient name', 'Full name'],
                ['phone', 'Phone', '+92 300 1234567'],
                ['houseNo', 'House / flat number', 'Apt 4B'],
                ['street', 'Street', 'Street name'],
                ['area', 'Area', 'Neighborhood'],
                ['city', 'City', 'City'],
                ['landmark', 'Landmark (optional)', 'Near ...'],
                ['deliveryInstructions', 'Delivery instructions (optional)', 'Gate code, floor...'],
              ] as const
            ).map(([key, title, placeholder]) => (
              <View key={key} style={styles.field}>
                <Text style={styles.label}>{title}</Text>
                <TextInput
                  style={styles.input}
                  value={String(form[key] ?? '')}
                  onChangeText={(value) => setField(key, value)}
                  placeholder={placeholder}
                  placeholderTextColor={colors.textMuted}
                  keyboardType={key === 'phone' ? 'phone-pad' : 'default'}
                />
              </View>
            ))}

            <Pressable
              onPress={() => setField('locationConfirmed', !form.locationConfirmed)}
              style={[styles.confirmRow, form.locationConfirmed && styles.confirmOn]}
            >
              <Ionicons
                name={form.locationConfirmed ? 'checkbox' : 'square-outline'}
                size={20}
                color={form.locationConfirmed ? colors.accentDark : colors.textSecondary}
              />
              <Text style={styles.cardMeta}>I confirm this pin and the full written address</Text>
            </Pressable>

            {error ? <Text style={styles.error}>{error}</Text> : null}
            <PrimaryButton
              label={busy ? 'Saving...' : editingId ? 'Update address' : 'Save address'}
              loading={busy}
              onPress={onSave}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingBottom: 28, gap: 10 },
  section: { marginTop: spacing.lg, color: colors.textSecondary, fontWeight: '600' },
  empty: { color: colors.textSecondary, marginBottom: 8 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1.5,
    borderColor: 'transparent',
    gap: 10,
  },
  cardSelected: { borderColor: colors.borderStrong },
  cardMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  homeIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontWeight: '700', color: colors.text },
  cardMeta: { marginTop: 2, color: colors.textSecondary, fontSize: 13, flex: 1 },
  cardActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14 },
  editLink: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  field: { gap: 6 },
  label: { fontWeight: '600', color: colors.text, fontSize: 13 },
  input: {
    height: 48,
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    color: colors.text,
  },
  error: { color: colors.danger, fontWeight: '600' },
  warnMeta: { marginTop: 4, color: colors.danger, fontSize: 12, fontWeight: '600' },
  hint: { color: colors.textSecondary, fontSize: 13 },
  locationBtn: { marginTop: 4 },
  mapWrap: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    paddingBottom: 10,
  },
  mapWebView: { width: '100%', height: 260, backgroundColor: colors.backgroundAlt },
  mapHint: { marginTop: 8, marginHorizontal: 12, fontWeight: '600', color: colors.text },
  countryRow: { flexDirection: 'row', gap: 8 },
  countryChip: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  countryOn: { borderColor: colors.borderStrong, backgroundColor: colors.accentSoft },
  countryText: { fontWeight: '700', color: colors.text, fontSize: 13 },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  confirmOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
});

