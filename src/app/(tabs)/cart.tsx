import { router } from '@/navigation/router';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CartItemCard } from '@/components/CartItemCard';
import { GlassCard, GlassInput } from '@/components/glass';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useApp } from '@/context/AppContext';
import { formatMoney } from '@/lib/format';
import { colors, radii, spacing } from '@/theme';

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
        contentContainerStyle={[styles.content, { paddingBottom: 140 }]}
        showsVerticalScrollIndicator={false}
      >
        {cart.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIconOuter}>
              <View style={styles.emptyIconInner}>
                <Ionicons
                  name={catalogStatus === 'error' ? 'cloud-offline-outline' : 'bag-handle-outline'}
                  size={38}
                  color={colors.primary}
                />
              </View>
            </View>
            <Text style={styles.emptyTitle}>
              {catalogStatus === 'error' ? 'Medicines unavailable' : 'Your cart is waiting'}
            </Text>
            <Text style={styles.emptyBody}>
              {catalogStatus === 'loading'
                ? 'Loading medicines for you…'
                : catalogStatus === 'error'
                  ? catalogError
                  : 'Looks like you have not added anything yet. Explore medicines and find what you need.'}
            </Text>
            {catalogStatus !== 'loading' ? (
              <Pressable style={styles.emptyButton} onPress={() => router.push('/')}>
                <Text style={styles.emptyButtonText}>
                  {catalogStatus === 'error' ? 'Try browsing' : 'Explore medicines'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
              </Pressable>
            ) : null}
            <Text style={styles.emptyHint}>Your selected items will appear here.</Text>
          </View>
        ) : (
          <>
            {storeSwitchMessage ? <Text style={styles.emptyBody}>{storeSwitchMessage}</Text> : null}
            {quoteError ? <Text style={styles.emptyBody}>{quoteError}</Text> : null}
            <GlassCard intensity="strong" padded={false} style={styles.itemsCard}>
              {cart.map((item) => {
                const product = getProduct(item.productId);
                if (!product) return null;
                return (
                  <View key={item.productId} style={styles.itemShell}>
                    <CartItemCard
                      product={product}
                      quantity={item.quantity}
                      onChangeQuantity={(qty) => setQuantity(item.productId, qty)}
                    />
                  </View>
                );
              })}
            </GlassCard>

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
                  {quote ? formatMoney(quote.deliveryCharge ?? 0) : 'â€”'}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Service</Text>
                <Text style={styles.summaryValue}>
                  {quote ? formatMoney(quote.serviceCharge ?? 0) : 'â€”'}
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
        <View style={[styles.footer, { bottom: 88 + insets.bottom + 12, paddingBottom: 12 }]}>
          <PrimaryButton
            label={`Checkout Â· ${formatMoney(total)}`}
            onPress={() => {
              const next = beginCheckout();
              if (next === 'auth' || !isAuthenticated) {
                // AuthNavigator remounts via session/authStatus â€” do not push SignIn onto Main.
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
  emptyIconOuter: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: '#E6F7F5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  emptyIconInner: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyButton: {
    marginTop: 22,
    minWidth: 190,
    minHeight: 48,
    paddingHorizontal: 24,
    borderRadius: 24,
    backgroundColor: '#2DB8A8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  emptyHint: {
    marginTop: 14,
    color: '#7A9290',
    fontSize: 12,
    textAlign: 'center',
  },  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  emptyBody: {
    color: colors.textSecondary,
    marginBottom: 12,
    textAlign: 'center',
  },
  itemsCard: {
    marginBottom: spacing.md,
    gap: 10,
    padding: 10,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  itemShell: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  promo: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    padding: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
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
    minHeight: 48,
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    color: colors.primaryContrast,
    fontWeight: '700',
  },
  summary: {
    gap: 14,
    padding: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 26,
    gap: 12,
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




