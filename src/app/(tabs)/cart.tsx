import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CartItemCard } from '@/components/CartItemCard';
import { GlassCard, GlassEmptyState, GlassInput } from '@/components/glass';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useApp } from '@/context/AppContext';
import { formatMoney } from '@/lib/format';
import { colors, radii, shadows, spacing } from '@/theme';

export default function CartScreen() {
  const insets = useSafeAreaInsets();
  const {
    cart,
    cartCount,
    discount,
    subtotal,
    total,
    promoApplied,
    activePromo,
    setQuantity,
    applyPromo,
    getProduct,
    quote,
    quoteError,
    storeSwitchMessage,
    catalogStatus,
    catalogError,
    refreshCatalog,
    beginCheckout,
    isAuthenticated,
    selectedStore,
    selectedStoreId,
  } = useApp();
  const [code, setCode] = useState(activePromo?.code ?? '');
  const [promoError, setPromoError] = useState('');

  useFocusEffect(
    useCallback(() => {
      void refreshCatalog();
    }, [refreshCatalog]),
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>My Cart</Text>
        <Text style={styles.count}>{cartCount} items</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 160 }]}
        showsVerticalScrollIndicator={false}
      >
        {cart.length === 0 ? (
          <View style={styles.empty}>
            <GlassEmptyState
              icon={catalogStatus === 'error' ? 'cloud-offline-outline' : 'bag-outline'}
              title={catalogStatus === 'error' ? 'Could not load medicines' : 'Your cart is empty'}
              message={
                catalogStatus === 'loading'
                  ? 'Loading the catalog…'
                  : catalogStatus === 'error'
                    ? catalogError
                    : 'Browse medicines and add them to your cart.'
              }
              actionLabel={catalogStatus === 'loading' ? undefined : 'Browse products'}
              onAction={catalogStatus === 'loading' ? undefined : () => router.push('/')}
            />
          </View>
        ) : (
          <>
            {storeSwitchMessage ? <Text style={styles.emptyBody}>{storeSwitchMessage}</Text> : null}
            {quoteError ? <Text style={styles.emptyBody}>{quoteError}</Text> : null}
            <View style={[styles.selectedStoreBanner, shadows.soft]}>
              <Ionicons name="storefront-outline" size={16} color={colors.accentDark} />
              <View style={{ flex: 1 }}>
                <Text style={styles.selectedStoreLabel}>Selected shopping store</Text>
                <Text style={styles.selectedStoreName}>
                  {selectedStore?.name ||
                    (selectedStoreId ? 'Selected store loading…' : 'No store selected yet')}
                </Text>
              </View>
              <Pressable onPress={() => router.push('/pharmacies')}>
                <Text style={styles.changeStore}>Browse</Text>
              </Pressable>
            </View>
            {(() => {
              const storeNames = Array.from(
                new Set(
                  cart
                    .map((item) => getProduct(item.productId)?.storeName)
                    .filter((name): name is string => Boolean(name)),
                ),
              );
              return storeNames.length > 1 ? (
                <Text style={styles.emptyBody}>
                  Multi-store cart · {storeNames.join(' · ')}. Checkout can split across pharmacies
                  when needed. Items are never silently deleted.
                </Text>
              ) : storeNames.length === 1 ? (
                <Text style={styles.emptyBody}>Cart items from {storeNames[0]}.</Text>
              ) : null;
            })()}
            {cart.map((item) => {
              const product = getProduct(item.productId);
              if (!product) {
                return (
                  <View key={item.productId} style={styles.missingCard}>
                    <Text style={styles.emptyTitle}>Loading item…</Text>
                    <Text style={styles.emptyBody}>
                      Keeping this line in your cart while product details refresh.
                    </Text>
                  </View>
                );
              }
              return (
                <CartItemCard
                  key={item.productId}
                  product={product}
                  quantity={item.quantity}
                  onChangeQuantity={(qty) => setQuantity(item.productId, qty)}
                />
              );
            })}

            <GlassCard intensity="soft" style={styles.promo}>
              <View style={styles.promoRow}>
                <View style={styles.promoInputWrap}>
                  <GlassInput
                    value={code}
                    onChangeText={setCode}
                    autoCapitalize="characters"
                    placeholder="Promo code"
                    leftIcon="pricetag-outline"
                    style={styles.promoInput}
                  />
                </View>
                <Pressable
                  onPress={() => {
                    setPromoError('');
                    void applyPromo(code).then((ok) => {
                      if (!ok) setPromoError('Promo code not found');
                    });
                  }}
                  style={({ pressed }) => [styles.apply, pressed && { opacity: 0.85 }]}
                >
                  <Text style={styles.applyText}>Apply</Text>
                </Pressable>
              </View>
            </GlassCard>
            {promoError ? <Text style={styles.emptyBody}>{promoError}</Text> : null}

            <GlassCard intensity="strong" style={styles.summary}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Products</Text>
                <Text style={styles.summaryValue}>
                  {formatMoney(quote?.productSubtotal ?? subtotal)}
                </Text>
              </View>
              {promoApplied && activePromo ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Promo ({activePromo.code})</Text>
                  <Text style={[styles.summaryValue, { color: colors.accent }]}>
                    -{formatMoney(discount)}
                  </Text>
                </View>
              ) : null}
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Delivery</Text>
                <Text style={styles.summaryValue}>
                  {quote ? formatMoney(quote.deliveryCharge ?? 0) : '—'}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Service</Text>
                <Text style={styles.summaryValue}>
                  {quote ? formatMoney(quote.serviceCharge ?? 0) : '—'}
                </Text>
              </View>
              {quote && (quote.bfpCharge ?? 0) > 0 ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>BFP</Text>
                  <Text style={styles.summaryValue}>{formatMoney(quote.bfpCharge)}</Text>
                </View>
              ) : null}
              <View style={styles.divider} />
              <View style={styles.summaryRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>{formatMoney(quote?.total ?? total)}</Text>
              </View>
            </GlassCard>
          </>
        )}
      </ScrollView>

      {cart.length > 0 ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 72 }]}>
          <PrimaryButton
            label={`Checkout · ${formatMoney(total)}`}
            onPress={() => {
              const next = beginCheckout();
              if (next === 'auth' || !isAuthenticated) {
                // AuthNavigator remounts via session/authStatus — do not push SignIn onto Main.
                return;
              }
              router.push('/checkout');
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  missingCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    gap: 4,
  },
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  count: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  content: {
    paddingHorizontal: spacing.xl,
  },
  empty: {
    marginTop: 80,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  emptyBody: {
    color: colors.textSecondary,
    marginBottom: 12,
    textAlign: 'center',
  },
  selectedStoreBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.md,
  },
  selectedStoreLabel: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  selectedStoreName: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
  changeStore: {
    color: colors.accentDark,
    fontWeight: '700',
    fontSize: 13,
  },
  promo: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    paddingVertical: spacing.sm,
  },
  promoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  promoInputWrap: {
    flex: 1,
  },
  promoInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 8,
  },
  apply: {
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  applyText: {
    color: colors.primaryContrast,
    fontWeight: '700',
  },
  summary: {
    gap: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    color: colors.textSecondary,
    fontSize: 15,
  },
  summaryValue: {
    fontWeight: '700',
    color: colors.text,
    fontSize: 15,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 4,
  },
  totalLabel: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: 'transparent',
  },
});
