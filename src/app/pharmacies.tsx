import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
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
import { loadStores } from '@/lib/api';
import { navigationRef } from '@/navigation/router';
import { colors, radii, shadows, spacing } from '@/theme';
import type { Pharmacy } from '@/types';

type SortMode = 'auto' | 'distance' | 'name' | 'rating';

function storeStatus(pharmacy: Pharmacy): { text: string; tone: 'ok' | 'warn' | 'bad' } {
  // Open/closed/paused first — delivery range is separate from shop hours.
  if (pharmacy.orderEligible === false) {
    if (pharmacy.orderEligibilityReason) {
      return { text: pharmacy.orderEligibilityReason, tone: 'bad' };
    }
    if (pharmacy.status === 'paused') return { text: 'Paused', tone: 'warn' };
    if (pharmacy.status === 'draft') return { text: 'Not published', tone: 'warn' };
    if (pharmacy.isOpen === false) return { text: 'Closed', tone: 'bad' };
    if (pharmacy.acceptingOrders === false) return { text: 'Not accepting orders', tone: 'bad' };
    return { text: 'Unavailable', tone: 'bad' };
  }
  if (pharmacy.available === false) {
    return { text: 'Outside delivery area', tone: 'warn' };
  }
  if (pharmacy.orderEligible) return { text: 'Open for orders', tone: 'ok' };
  if (pharmacy.status === 'paused') return { text: 'Paused', tone: 'warn' };
  if (pharmacy.status === 'draft') return { text: 'Not published', tone: 'warn' };
  if (pharmacy.isOpen === false) return { text: 'Closed', tone: 'bad' };
  if (pharmacy.acceptingOrders === false) return { text: 'Not accepting orders', tone: 'bad' };
  return { text: 'Check availability', tone: 'warn' };
}

function sortStores(rows: Pharmacy[], sort: SortMode): Pharmacy[] {
  return [...rows].sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name);
    if (sort === 'rating') return b.rating - a.rating;
    if (sort === 'distance') {
      const aDist = a.deliveryDistanceKm;
      const bDist = b.deliveryDistanceKm;
      if (aDist != null && bDist != null && aDist !== bDist) return aDist - bDist;
      if (aDist != null && bDist == null) return -1;
      if (aDist == null && bDist != null) return 1;
      return a.name.localeCompare(b.name);
    }
    const aEligible = a.orderEligible ? 0 : 1;
    const bEligible = b.orderEligible ? 0 : 1;
    if (aEligible !== bEligible) return aEligible - bEligible;
    const aAvail = a.available === false ? 1 : 0;
    const bAvail = b.available === false ? 1 : 0;
    if (aAvail !== bAvail) return aAvail - bAvail;
    const aDist = a.deliveryDistanceKm;
    const bDist = b.deliveryDistanceKm;
    if (aDist != null && bDist != null && aDist !== bDist) return aDist - bDist;
    if (aDist != null && bDist == null) return -1;
    if (aDist == null && bDist != null) return 1;
    return a.name.localeCompare(b.name);
  });
}

export default function PharmaciesScreen() {
  const insets = useSafeAreaInsets();
  const { selectedStoreId, selectedAddressId, addresses } = useApp();
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortMode>('auto');
  const [openOnly, setOpenOnly] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const address = addresses.find((item) => item.id === selectedAddressId);
      const next = await loadStores(
        address
          ? {
              addressId: address.id,
              lat: address.latitude ?? undefined,
              lng: address.longitude ?? undefined,
              city: address.city || undefined,
              country: address.country || undefined,
              sort,
              openOnly,
            }
          : selectedAddressId
            ? { addressId: selectedAddressId, sort, openOnly }
            : { sort, openOnly },
      );
      setPharmacies(next);
      setStatus('ready');
    } catch (err: unknown) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Could not load stores');
    }
  }, [addresses, openOnly, selectedAddressId, sort]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = !q
      ? pharmacies
      : pharmacies.filter((pharmacy) =>
          [
            pharmacy.name,
            pharmacy.address,
            pharmacy.city,
            pharmacy.pharmacist,
            pharmacy.phone,
            ...(pharmacy.deliveryCities ?? []),
          ]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(q)),
        );
    return sortStores(rows, sort);
  }, [pharmacies, query, sort]);

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <ScreenHeader title="Stores" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.hint}>
          Open a store to browse its catalog. Shopping here is separate — your cart is not remapped
          until you confirm Shop here.
        </Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search by name, area, city, or pharmacist"
          placeholderTextColor={colors.textMuted}
          style={styles.search}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sortRow}
        >
          {(
            [
              { id: 'auto' as const, label: 'Best match' },
              { id: 'distance' as const, label: 'Distance' },
              { id: 'name' as const, label: 'Name' },
              { id: 'rating' as const, label: 'Rating' },
            ] as const
          ).map((item) => (
            <Pressable
              key={item.id}
              style={[styles.sortChip, sort === item.id && styles.sortChipActive]}
              onPress={() => setSort(item.id)}
            >
              <Text style={[styles.sortChipText, sort === item.id && styles.sortChipTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
          <Pressable
            style={[styles.sortChip, openOnly && styles.sortChipActive]}
            onPress={() => setOpenOnly((value) => !value)}
          >
            <Text style={[styles.sortChipText, openOnly && styles.sortChipTextActive]}>
              Open only
            </Text>
          </Pressable>
        </ScrollView>
        {status === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
        {status === 'error' ? (
          <View style={styles.errorBox}>
            <Text style={styles.meta}>{error}</Text>
            <PrimaryButton label="Retry" onPress={() => void refresh()} />
          </View>
        ) : null}
        {status === 'ready' && filtered.length === 0 ? (
          <Text style={styles.meta}>
            {pharmacies.length === 0
              ? 'No stores available for your delivery area right now.'
              : 'No stores match your search.'}
          </Text>
        ) : null}
        {filtered.map((pharmacy) => {
          const selected = pharmacy.id === selectedStoreId;
          const badge = storeStatus(pharmacy);
          const deliveryLabel =
            pharmacy.available === false
              ? 'Delivery unavailable for your address'
              : (pharmacy.deliveryCities ?? []).length
                ? `Delivers to ${(pharmacy.deliveryCities ?? []).join(', ')}`
                : pharmacy.city
                  ? `Based in ${pharmacy.city}`
                  : null;
          return (
            <View key={pharmacy.id} style={[styles.card, shadows.soft, selected && styles.selected]}>
              <Pressable
                onPress={() => {
                  // Browse only — never select/remap cart here. Shop here is on Store Detail.
                  if (navigationRef.isReady()) {
                    navigationRef.navigate('StoreDetail', { storeId: pharmacy.id });
                    return;
                  }
                  router.push(`/store/${encodeURIComponent(pharmacy.id)}`);
                }}
                style={styles.cardMain}
              >
                <View style={styles.icon}>
                  <Ionicons name="storefront" size={18} color={colors.accentDark} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{pharmacy.name}</Text>
                  <Text style={styles.meta}>{pharmacy.address}</Text>
                  <Text style={styles.meta}>
                    {[
                      pharmacy.distance || null,
                      pharmacy.openUntil ? `Open until ${pharmacy.openUntil}` : null,
                      `★ ${pharmacy.rating}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {deliveryLabel ? <Text style={styles.meta}>{deliveryLabel}</Text> : null}
                  {pharmacy.pharmacist ? (
                    <Text style={styles.meta}>Pharmacist: {pharmacy.pharmacist}</Text>
                  ) : null}
                  {pharmacy.phone ? <Text style={styles.meta}>{pharmacy.phone}</Text> : null}
                  <View
                    style={[
                      styles.badge,
                      badge.tone === 'ok' && styles.badgeOk,
                      badge.tone === 'warn' && styles.badgeWarn,
                      badge.tone === 'bad' && styles.badgeBad,
                    ]}
                  >
                    <Text style={styles.badgeText}>{badge.text}</Text>
                  </View>
                  {selected ? <Text style={styles.active}>Active shopping store</Text> : null}
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
              </Pressable>
              <Pressable
                style={styles.messageBtn}
                onPress={() => {
                  router.push(
                    `/pharmacist-chat?storeId=${encodeURIComponent(pharmacy.id)}&storeName=${encodeURIComponent(pharmacy.name)}`,
                  );
                }}
              >
                <Ionicons name="chatbubbles-outline" size={16} color={colors.accentDark} />
                <Text style={styles.messageText}>Message Pharmacy</Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  hint: {
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    lineHeight: 18,
  },
  search: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  sortRow: {
    gap: 8,
    paddingBottom: 4,
  },
  sortChip: {
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sortChipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  sortChipText: {
    color: colors.textSecondary,
    fontWeight: '600',
    fontSize: 12,
  },
  sortChipTextActive: {
    color: colors.accentDark,
  },
  errorBox: {
    gap: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 12,
  },
  cardMain: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  selected: {
    borderColor: colors.accent,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontWeight: '700',
    color: colors.text,
    fontSize: 16,
  },
  meta: {
    marginTop: 3,
    color: colors.textSecondary,
    fontSize: 13,
  },
  badge: {
    alignSelf: 'flex-start',
    marginTop: 8,
    borderRadius: radii.lg,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeOk: { backgroundColor: '#D8F3E8' },
  badgeWarn: { backgroundColor: '#FFF3CD' },
  badgeBad: { backgroundColor: '#FDE2E1' },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
  },
  active: {
    marginTop: 6,
    color: colors.accentDark,
    fontWeight: '700',
    fontSize: 12,
  },
  messageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingVertical: 11,
  },
  messageText: {
    color: colors.accentDark,
    fontWeight: '700',
    fontSize: 13,
  },
});
