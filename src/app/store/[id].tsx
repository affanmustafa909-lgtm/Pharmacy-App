import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import type { RootStackParamList } from '@/navigation/types';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Dimensions,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleButton } from '@/components/CircleButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ProductCard } from '@/components/ProductCard';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/context/ToastContext';
import { loadCatalog, loadCategories, loadStore } from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';
import type { Pharmacy, Product } from '@/types';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = (SCREEN_WIDTH - spacing.xl * 2 - spacing.md) / 2;

const DAY_LABELS: { key: string; label: string }[] = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

function statusLabel(store: Pharmacy | null): { text: string; tone: 'ok' | 'warn' | 'bad' } {
  if (!store) return { text: 'Loading', tone: 'warn' };
  const reason = store.orderEligibilityReason?.trim();
  if (store.orderEligible === false) {
    if (reason) return { text: reason, tone: 'bad' };
    if (store.status === 'paused') return { text: 'Temporarily paused', tone: 'warn' };
    if (store.status === 'draft') return { text: 'Not published', tone: 'warn' };
    if (store.isOpen === false) return { text: 'Currently closed', tone: 'bad' };
    if (store.acceptingOrders === false) return { text: 'Not accepting orders', tone: 'bad' };
    return { text: 'Unavailable', tone: 'bad' };
  }
  if (store.available === false) return { text: 'Outside delivery area', tone: 'warn' };
  if (store.orderEligible) return { text: 'Open for orders', tone: 'ok' };
  return { text: 'Unavailable', tone: 'bad' };
}

function formatHourLabel(value: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return value;
  const hour = Number(match[1]);
  const minute = match[2];
  const period = hour >= 12 ? 'PM' : 'AM';
  const display = hour % 12 || 12;
  return `${display}:${minute} ${period}`;
}

export default function StoreDetailScreen() {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const route = useRoute<RouteProp<RootStackParamList, 'StoreDetail'>>();
  const storeId = route.params?.storeId ?? '';
  const {
    selectedStoreId,
    selectStoreForCheckout,
    cart,
    getProduct,
    rememberProducts,
    selectedAddressId,
    addresses,
  } = useApp();

  const [store, setStore] = useState<Pharmacy | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [category, setCategory] = useState<string>('all');
  const [products, setProducts] = useState<Product[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [shopping, setShopping] = useState(false);
  const [switchConfirmVisible, setSwitchConfirmVisible] = useState(false);

  const load = useCallback(async () => {
    if (!storeId) {
      setStatus('error');
      setError('Missing store id');
      return;
    }
    setStatus('loading');
    setError('');
    try {
      const address = addresses.find((item) => item.id === selectedAddressId);
      const nextStore = await loadStore(
        storeId,
        address
          ? {
              addressId: address.id,
              lat: address.latitude ?? undefined,
              lng: address.longitude ?? undefined,
              city: address.city || undefined,
              country: address.country || undefined,
            }
          : selectedAddressId
            ? { addressId: selectedAddressId }
            : undefined,
      );
      setStore(nextStore);
      if (nextStore.orderEligible === false) {
        setCategories([]);
        setProducts([]);
        setStatus('ready');
        return;
      }
      const [nextCategories, nextProducts] = await Promise.all([
        loadCategories(storeId),
        loadCatalog({ storeId }),
      ]);
      setCategories(nextCategories);
      setProducts(nextProducts);
      rememberProducts(nextProducts);
      setStatus('ready');
    } catch (err: unknown) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Could not load store');
    }
  }, [addresses, rememberProducts, selectedAddressId, storeId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    if (category === 'all') return products;
    return products.filter((product) => product.category === category);
  }, [category, products]);

  const badge = statusLabel(store);
  const isShoppingHere = selectedStoreId === storeId;

  const cartHasOtherStoreItems = useMemo(() => {
    return cart.some((item) => {
      const product = getProduct(item.productId);
      return Boolean(product?.storeId && product.storeId !== storeId);
    });
  }, [cart, getProduct, storeId]);

  const weeklyRows = useMemo(() => {
    if (!store?.weeklyHours) return [];
    return DAY_LABELS.map((day) => {
      const closed = (store.closedDays ?? []).some(
        (value) => value.trim().toLowerCase().startsWith(day.key),
      );
      const hours = store.weeklyHours?.[day.key];
      if (closed) return { label: day.label, value: 'Closed' };
      if (hours?.open && hours?.close) {
        return {
          label: day.label,
          value: `${formatHourLabel(hours.open)} ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“ ${formatHourLabel(hours.close)}`,
        };
      }
      return null;
    }).filter((row): row is { label: string; value: string } => row != null);
  }, [store]);

  const switchStore = async () => {
    setSwitchConfirmVisible(false);
    setShopping(true);
    try {
      await selectStoreForCheckout(storeId);
      router.push('/');
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Try again in a moment.',
        'error',
      );
    } finally {
      setShopping(false);
    }
  };

  const onShopHere = () => {
    if (!store?.orderEligible) {
      showToast(
        store?.orderEligibilityReason || 'This store is not accepting orders right now.',
        'warning',
      );
      return;
    }

    if (store.available === false) {
      showToast(
        'Checkout is blocked for your current delivery address.',
        'warning',
      );
      return;
    }

    if (isShoppingHere) {
      router.push('/');
      return;
    }

    if (cart.length && cartHasOtherStoreItems) {
      setSwitchConfirmVisible(true);
      return;
    }

    void switchStore();
  };
  const openPhone = () => {
    const phone = store?.phone?.trim();
    if (!phone) {
      showToast('This store has not published a phone number yet.', 'warning');
      return;
    }
    void Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`);
  };

  const openMap = () => {
    if (store?.mapLat == null || store?.mapLng == null) {
      showToast('A verified Pakistan map pin has not been set for this store.', 'warning');
      return;
    }
    const url = `https://www.google.com/maps/search/?api=1&query=${store.mapLat},${store.mapLng}`;
    void Linking.openURL(url);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <CircleButton icon="chevron-back" onPress={() => router.back()} />
        <Text style={styles.topTitle} numberOfLines={1}>
          {store?.name || 'Store'}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {status === 'loading' ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      ) : null}
      {status === 'error' ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
          <PrimaryButton label="Retry" onPress={() => void load()} />
        </View>
      ) : null}

      {status === 'ready' && store ? (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
          <View style={[styles.hero, shadows.soft]}>
            <View style={styles.heroIcon}>
              <Ionicons name="storefront" size={22} color={colors.accentDark} />
            </View>
            <Text style={styles.name}>{store.name}</Text>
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
            <Text style={styles.meta}>{store.address || 'Address not published yet'}</Text>
            {store.city ? <Text style={styles.meta}>{store.city}</Text> : null}
            <Text style={styles.meta}>
              {[
                store.distance ? store.distance : null,
                store.openUntil ? `Open until ${store.openUntil}` : null,
                `ÃƒÂ¢Ã‹Å“Ã¢â‚¬Â¦ ${store.rating}`,
              ]
                .filter(Boolean)
                .join(' Ãƒâ€šÃ‚Â· ')}
            </Text>
            {store.pharmacist ? (
              <Text style={styles.meta}>Pharmacist: {store.pharmacist}</Text>
            ) : (
              <Text style={styles.meta}>Pharmacist details not published yet</Text>
            )}
            {store.phone ? (
              <Pressable onPress={openPhone}>
                <Text style={styles.linkMeta}>Phone: {store.phone}</Text>
              </Pressable>
            ) : (
              <Text style={styles.meta}>Phone not published yet</Text>
            )}
            {(store.deliveryCities ?? []).length ? (
              <Text style={styles.meta}>
                Delivery cities: {(store.deliveryCities ?? []).join(', ')}
              </Text>
            ) : (
              <Text style={styles.meta}>
                Multi-city delivery list not configured
                {store.city ? ` Ãƒâ€šÃ‚Â· store city ${store.city}` : ''}
              </Text>
            )}
            {isShoppingHere ? <Text style={styles.shoppingHere}>Shopping here</Text> : null}
          </View>

          {weeklyRows.length ? (
            <View style={[styles.hoursCard, shadows.soft]}>
              <Text style={styles.sectionTitle}>Opening hours (Pakistan)</Text>
              {weeklyRows.map((row) => (
                <View key={row.label} style={styles.hoursRow}>
                  <Text style={styles.hoursDay}>{row.label}</Text>
                  <Text style={styles.hoursValue}>{row.value}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.actions}>
            <PrimaryButton
              label={
                isShoppingHere
                  ? 'Continue shopping'
                  : store.orderEligible
                    ? 'Shop here'
                    : 'Unavailable'
              }
              onPress={onShopHere}
              loading={shopping}
              disabled={store.orderEligible === false}
            />
            <View style={styles.secondaryActions}>
              <Pressable style={styles.messageBtn} onPress={openPhone}>
                <Ionicons name="call-outline" size={16} color={colors.accentDark} />
                <Text style={styles.messageText}>Call</Text>
              </Pressable>
              <Pressable style={styles.messageBtn} onPress={openMap}>
                <Ionicons name="map-outline" size={16} color={colors.accentDark} />
                <Text style={styles.messageText}>Map</Text>
              </Pressable>
              <Pressable
                style={styles.messageBtn}
                onPress={() =>
                  router.push(
                    `/pharmacist-chat?storeId=${encodeURIComponent(store.id)}&storeName=${encodeURIComponent(store.name)}`,
                  )
                }
              >
                <Ionicons name="chatbubbles-outline" size={16} color={colors.accentDark} />
                <Text style={styles.messageText}>Message</Text>
              </Pressable>
            </View>
          </View>

          {!store.orderEligible ? (
            <Text style={styles.hint}>
              Catalog shopping is closed for this store
              {store.orderEligibilityReason ? `: ${store.orderEligibilityReason}` : '.'}
            </Text>
          ) : (
            <Text style={styles.hint}>
              Browsing this store does not change your cart. Tap Shop here only when you want to
              switch the active shopping pharmacy.
            </Text>
          )}

          {store.orderEligible ? (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                <Pressable
                  style={[styles.chip, category === 'all' && styles.chipActive]}
                  onPress={() => setCategory('all')}
                >
                  <Text style={[styles.chipText, category === 'all' && styles.chipTextActive]}>
                    All
                  </Text>
                </Pressable>
                {categories.map((item) => (
                  <Pressable
                    key={item}
                    style={[styles.chip, category === item && styles.chipActive]}
                    onPress={() => setCategory(item)}
                  >
                    <Text style={[styles.chipText, category === item && styles.chipTextActive]}>
                      {item}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Text style={styles.sectionTitle}>
                {filtered.length} product{filtered.length === 1 ? '' : 's'}
              </Text>
              <View style={styles.grid}>
                {filtered.map((item) => (
                  <ProductCard key={item.id} product={item} width={CARD_WIDTH} />
                ))}
              </View>
              {filtered.length === 0 ? (
                <Text style={styles.meta}>No products available in this category.</Text>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      ) : null}
      <Modal
        visible={switchConfirmVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSwitchConfirmVisible(false)}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Switch shopping store?</Text>
            <Text style={styles.confirmMessage}>
              Your cart has items from another pharmacy. Switching remaps matching
              medicines to this store and may drop unavailable items. Keep browsing
              to leave your cart unchanged.
            </Text>
            <Text style={styles.confirmStore}>
              {store?.name || 'Selected pharmacy'}
            </Text>
            <Pressable
              style={styles.confirmPrimary}
              disabled={shopping}
              onPress={() => void switchStore()}
            >
              <Text style={styles.confirmPrimaryText}>Shop here</Text>
            </Pressable>
            <Pressable
              style={styles.confirmSecondary}
              onPress={() => setSwitchConfirmVisible(false)}
            >
              <Text style={styles.confirmSecondaryText}>Keep browsing</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  content: {
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  centered: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  hero: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: 6,
  },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  name: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radii.lg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 4,
    marginBottom: 4,
  },
  badgeOk: { backgroundColor: '#D8F3E8' },
  badgeWarn: { backgroundColor: '#FFF3CD' },
  badgeBad: { backgroundColor: '#FDE2E1' },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },
  meta: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  linkMeta: {
    color: colors.accentDark,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  shoppingHere: {
    marginTop: 8,
    color: colors.accentDark,
    fontWeight: '700',
    fontSize: 13,
  },
  hoursCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: 8,
  },
  hoursRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  hoursDay: {
    color: colors.text,
    fontWeight: '600',
    fontSize: 13,
    width: 42,
  },
  hoursValue: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'right',
  },
  actions: {
    gap: 10,
  },
  secondaryActions: {
    flexDirection: 'row',
    gap: 8,
  },
  messageBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingVertical: 12,
  },
  messageText: {
    color: colors.accentDark,
    fontWeight: '700',
    fontSize: 12,
  },
  hint: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  chips: {
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  chipText: {
    color: colors.textSecondary,
    fontWeight: '600',
    fontSize: 13,
  },
  chipTextActive: {
    color: colors.accentDark,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginTop: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(16, 39, 35, 0.42)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: spacing.xl,
    gap: spacing.md,
  },
  confirmTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.text,
  },
  confirmMessage: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
  },
  confirmStore: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.accentDark,
  },
  confirmPrimary: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: '#159E96',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmPrimaryText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
  confirmSecondary: {
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: '#F3FAF8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmSecondaryText: {
    color: '#287A72',
    fontWeight: '700',
    fontSize: 14,
  },  errorText: {
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
});
