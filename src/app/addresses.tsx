import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import type { RootStackParamList } from '@/navigation/types';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { isAddressComplete, missingAddressFields } from '@/lib/addressComplete';
import { reverseGeocodeAddress } from '@/lib/api';
import { getDeviceLocation } from '@/lib/location';
import { consumePendingAddressMapResult } from '@/lib/pendingAddressMap';
import { colors, radii, shadows, spacing } from '@/theme';
import type { Address } from '@/types';

type FormState = {
  label: string;
  street: string;
  subCity: string;
  city: string;
  landmark: string;
  phone: string;
  line: string;
  state: string;
  country: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
};

const emptyForm = (): FormState => ({
  label: 'Home',
  street: '',
  subCity: '',
  city: '',
  landmark: '',
  phone: '',
  line: '',
  state: '',
  country: '',
  postalCode: '',
  latitude: null,
  longitude: null,
  isDefault: false,
});

function fromAddress(item: Address): FormState {
  return {
    label: item.label || 'Home',
    street: item.street || '',
    subCity: item.subCity || '',
    city: item.city || '',
    landmark: item.landmark || '',
    phone: item.phone || '',
    line: item.line || '',
    state: item.state || '',
    country: item.country || '',
    postalCode: item.postalCode || '',
    latitude: item.latitude ?? null,
    longitude: item.longitude ?? null,
    isDefault: Boolean(item.isDefault),
  };
}

export default function AddressesScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'Addresses'>>();
  const completeId = route.params?.completeId;
  const returnTo = route.params?.returnTo;
  const {
    addresses,
    selectedAddressId,
    setSelectedAddressId,
    refreshAddresses,
    addAddress,
    editAddress,
    removeAddress,
    setDefaultAddress,
  } = useApp();

  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const openComplete = useCallback((item: Address) => {
    setSelectedAddressId(item.id);
    setEditingId(item.id);
    setForm(fromAddress(item));
    setInfo(
      missingAddressFields(item).length
        ? `Complete missing: ${missingAddressFields(item).join(', ')}.`
        : 'Review and save this address.',
    );
    setError('');
  }, [setSelectedAddressId]);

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
            if (target) setSelectedAddressId(target.id);
          }
        })
        .catch(() => undefined);
      const pending = consumePendingAddressMapResult();
      if (pending) {
        setForm((prev) => ({
          ...prev,
          label: prev.label || 'Home',
          street: pending.street || prev.street,
          subCity: pending.subCity || prev.subCity,
          city: pending.city || prev.city,
          state: pending.state || prev.state,
          country: pending.country || prev.country,
          postalCode: pending.postalCode || prev.postalCode,
          line: pending.line || prev.line,
          latitude: pending.latitude,
          longitude: pending.longitude,
        }));
        setInfo('Map location applied. Review details and save.');
        setError('');
      }
      return () => {
        active = false;
      };
    }, [refreshAddresses, completeId, openComplete, setSelectedAddressId]),
  );

  useEffect(() => {
    const params = route.params;
    if (!params?.fromMap) return;
    setEditingId(null);
    setForm((prev) => ({
      ...prev,
      label: prev.label || 'Home',
      street: params.street ?? prev.street,
      subCity: params.subCity ?? prev.subCity,
      city: params.city ?? prev.city,
      state: params.state ?? prev.state,
      country: params.country ?? prev.country,
      postalCode: params.postalCode ?? prev.postalCode,
      line: params.line ?? prev.line,
      latitude: params.latitude != null ? Number(params.latitude) : prev.latitude,
      longitude: params.longitude != null ? Number(params.longitude) : prev.longitude,
    }));
    setInfo('Map location applied. Review details and save.');
    setError('');
  }, [route.params]);

  const patch = (next: Partial<FormState>) => setForm((prev) => ({ ...prev, ...next }));

  const validate = () => {
    if (!form.label.trim()) return 'Enter a label';
    if (!form.phone.trim() || form.phone.replace(/\D/g, '').length < 8) {
      return 'Enter a valid phone number';
    }
    if (!form.street.trim() && !form.city.trim() && !form.line.trim()) {
      return 'Enter a street, area/city, or full address';
    }
    if (!form.city.trim()) return 'Enter a city';
    if (form.latitude == null || form.longitude == null) {
      return 'Set a map pin with current location or the map picker';
    }
    return '';
  };

  const onSave = () => {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setBusy(true);
    setError('');
    const payload = {
      label: form.label.trim(),
      street: form.street.trim(),
      subCity: form.subCity.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      country: form.country.trim(),
      postalCode: form.postalCode.trim(),
      landmark: form.landmark.trim(),
      phone: form.phone.trim(),
      line: form.line.trim() || undefined,
      latitude: form.latitude,
      longitude: form.longitude,
      isDefault: form.isDefault || addresses.length === 0,
    };
    const action = editingId ? editAddress(editingId, payload) : addAddress(payload);
    void action
      .then((saved) => {
        setForm(emptyForm());
        setEditingId(null);
        setSelectedAddressId(saved.id);
        setInfo(editingId ? 'Address updated.' : 'Address saved.');
        if (returnTo === 'Checkout') {
          router.replace('/checkout');
          return;
        }
        router.back();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not save address');
      })
      .finally(() => setBusy(false));
  };

  const selectOrComplete = (item: Address) => {
    if (!isAddressComplete(item)) {
      openComplete(item);
      return;
    }
    setSelectedAddressId(item.id);
    if (returnTo === 'Checkout') {
      router.replace('/checkout');
      return;
    }
    router.back();
  };

  const onUseCurrentLocation = () => {
    setLocating(true);
    setError('');
    setInfo('');
    void getDeviceLocation()
      .then(async (coords) => {
        patch({ latitude: coords.latitude, longitude: coords.longitude });
        const place = await reverseGeocodeAddress(coords.latitude, coords.longitude);
        if (!place) {
          setInfo('Location captured. Fill in the address details.');
          return;
        }
        patch({
          latitude: place.latitude,
          longitude: place.longitude,
          street: place.street || form.street,
          subCity: place.subCity || form.subCity,
          city: place.city || form.city,
          state: place.state || form.state,
          country: place.country || form.country,
          postalCode: place.postalCode || form.postalCode,
          line: place.displayName,
        });
        setInfo('Current location applied. Review and save.');
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not get current location');
      })
      .finally(() => setLocating(false));
  };

  const openMap = () => {
    const lat = form.latitude ?? undefined;
    const lng = form.longitude ?? undefined;
    const qs = new URLSearchParams();
    if (lat != null && lng != null) {
      qs.set('latitude', String(lat));
      qs.set('longitude', String(lng));
    }
    const suffix = qs.toString() ? `?${qs}` : '';
    router.push(`/addresses/map${suffix}`);
  };

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <ScreenHeader title="Delivery address" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.section}>Saved addresses</Text>
        {addresses.length === 0 ? (
          <Text style={styles.empty}>No saved address yet. Add one below.</Text>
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
                    <View style={styles.titleRow}>
                      <Text style={styles.cardTitle}>{item.label}</Text>
                      {item.isDefault ? <Text style={styles.badge}>Default</Text> : null}
                      {selected ? <Text style={styles.badgeSelected}>Selected</Text> : null}
                    </View>
                    <Text style={styles.cardMeta}>{item.line}</Text>
                    {!complete ? (
                      <Text style={styles.coordsWarn}>
                        Missing {missingAddressFields(item).join(', ')} — tap to complete
                      </Text>
                    ) : item.latitude != null && item.longitude != null ? (
                      <Text style={styles.coords}>
                        {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                      </Text>
                    ) : (
                      <Text style={styles.coordsWarn}>No map pin yet</Text>
                    )}
                  </View>
                  {selected ? (
                    <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
                  ) : null}
                </Pressable>
                <View style={styles.cardActions}>
                  <Pressable
                    onPress={() => {
                      setEditingId(item.id);
                      setForm(fromAddress(item));
                      setInfo('Editing address');
                      setError('');
                    }}
                  >
                    <Text style={styles.link}>Edit</Text>
                  </Pressable>
                  {!item.isDefault ? (
                    <Pressable
                      onPress={() => {
                        void setDefaultAddress(item.id).catch((err: unknown) => {
                          setError(err instanceof Error ? err.message : 'Could not set default');
                        });
                      }}
                    >
                      <Text style={styles.link}>Set default</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => {
                      void removeAddress(item.id).catch((err: unknown) => {
                        setError(err instanceof Error ? err.message : 'Could not delete address');
                      });
                    }}
                  >
                    <Text style={[styles.link, { color: colors.danger }]}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}

        <Text style={styles.section}>{editingId ? 'Edit address' : 'Add new address'}</Text>
        <View style={[styles.form, shadows.soft]}>
          <View style={styles.tools}>
            <Pressable style={styles.toolBtn} onPress={onUseCurrentLocation} disabled={locating || busy}>
              {locating ? (
                <ActivityIndicator color={colors.accentDark} />
              ) : (
                <>
                  <Ionicons name="navigate-outline" size={16} color={colors.accentDark} />
                  <Text style={styles.toolText}>Use current location</Text>
                </>
              )}
            </Pressable>
            <Pressable style={styles.toolBtn} onPress={openMap} disabled={busy}>
              <Ionicons name="map-outline" size={16} color={colors.accentDark} />
              <Text style={styles.toolText}>Choose on map</Text>
            </Pressable>
          </View>

          <Text style={styles.fieldLabel}>Label</Text>
          <TextInput
            value={form.label}
            onChangeText={(label) => patch({ label })}
            placeholder="Home, Work, Other"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          <Text style={styles.fieldLabel}>Street</Text>
          <TextInput
            value={form.street}
            onChangeText={(street) => patch({ street })}
            placeholder="Street and number"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          <Text style={styles.fieldLabel}>Apartment / area</Text>
          <TextInput
            value={form.subCity}
            onChangeText={(subCity) => patch({ subCity })}
            placeholder="Apartment, floor, neighborhood"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          <Text style={styles.fieldLabel}>City</Text>
          <TextInput
            value={form.city}
            onChangeText={(city) => patch({ city })}
            placeholder="City"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          <Text style={styles.fieldLabel}>Landmark / delivery instructions</Text>
          <TextInput
            value={form.landmark}
            onChangeText={(landmark) => patch({ landmark })}
            placeholder="Gate code, building color, notes for rider"
            placeholderTextColor={colors.textMuted}
            multiline
            style={[styles.input, styles.area]}
          />

          <Text style={styles.fieldLabel}>Phone</Text>
          <TextInput
            value={form.phone}
            onChangeText={(phone) => patch({ phone })}
            placeholder="Contact phone"
            placeholderTextColor={colors.textMuted}
            keyboardType="phone-pad"
            style={styles.input}
          />

          <Pressable
            style={styles.defaultRow}
            onPress={() => patch({ isDefault: !form.isDefault })}
          >
            <Ionicons
              name={form.isDefault ? 'checkbox' : 'square-outline'}
              size={20}
              color={form.isDefault ? colors.accentDark : colors.textMuted}
            />
            <Text style={styles.defaultText}>Set as default delivery address</Text>
          </Pressable>

          {form.latitude != null && form.longitude != null ? (
            <Text style={styles.coords}>
              Pin: {form.latitude.toFixed(5)}, {form.longitude.toFixed(5)}
            </Text>
          ) : (
            <Text style={styles.coordsWarn}>No coordinates yet — use map or current location for accurate delivery.</Text>
          )}

          {info ? <Text style={styles.info}>{info}</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <PrimaryButton
            label={busy ? 'Saving…' : editingId ? 'Save changes' : 'Save address'}
            loading={busy}
            onPress={onSave}
            style={{ marginTop: 8 }}
          />
          {editingId ? (
            <Pressable
              onPress={() => {
                setEditingId(null);
                setForm(emptyForm());
                setInfo('');
              }}
              style={{ marginTop: 8, alignItems: 'center' }}
            >
              <Text style={styles.link}>Cancel edit</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingBottom: 40 },
  section: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  empty: { color: colors.textSecondary, marginBottom: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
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
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  cardTitle: { fontWeight: '700', color: colors.text },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accentDark,
    backgroundColor: colors.accentSoft,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeSelected: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
    backgroundColor: colors.backgroundAlt,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  cardMeta: { marginTop: 2, color: colors.textSecondary, fontSize: 13 },
  coords: { marginTop: 4, color: colors.textMuted, fontSize: 12 },
  coordsWarn: { marginTop: 4, color: colors.warning, fontSize: 12, fontWeight: '600' },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  link: { color: colors.accentDark, fontWeight: '700', fontSize: 13 },
  form: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg, gap: 8 },
  tools: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  toolBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.lg,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 8,
  },
  toolText: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
  fieldLabel: { marginTop: 4, fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  input: {
    minHeight: 48,
    borderRadius: radii.lg,
    backgroundColor: colors.background,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  area: { minHeight: 88, textAlignVertical: 'top' },
  defaultRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  defaultText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  info: { color: colors.accentDark, fontSize: 13, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 13, fontWeight: '600' },
});
