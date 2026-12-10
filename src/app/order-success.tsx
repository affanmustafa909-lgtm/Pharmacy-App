import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { ConfettiBurst } from '@/components/ConfettiBurst';
import { GlassCard } from '@/components/glass';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useApp } from '@/context/AppContext';
import { paymentMethodCaption } from '@/lib/customerCleanup';
import { formatMoney } from '@/lib/format';
import { colors, radii, shadows, spacing } from '@/theme';

export default function OrderSuccessScreen() {
  const { lastOrder } = useApp();
  const ring = useSharedValue(0.85);

  useEffect(() => {
    if (!lastOrder) {
      const timer = setTimeout(() => {
        router.replace('/orders');
      }, 1200);
      return () => clearTimeout(timer);
    }

    ring.value = withDelay(
      120,
      withTiming(1.15, { duration: 700, easing: Easing.out(Easing.cubic) }),
    );

    const timer = setTimeout(() => {
      router.replace(`/track-order?orderNumber=${encodeURIComponent(lastOrder.id)}`);
    }, 2200);
    return () => clearTimeout(timer);
  }, [lastOrder, ring]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ring.value }],
    opacity: 2 - ring.value,
  }));

  if (!lastOrder) {
    return (
      <View style={styles.screen}>
        <Animated.Text entering={FadeIn.delay(80)} style={styles.title}>
          Order details unavailable
        </Animated.Text>
        <Animated.Text entering={FadeIn.delay(120)} style={styles.subtitle}>
          We could not load this order on the device. Opening your orders…
        </Animated.Text>
        <Animated.View entering={FadeInDown.delay(160)} style={styles.actions}>
          <PrimaryButton label="View orders" onPress={() => router.replace('/orders')} />
          <PrimaryButton
            label="Back to Home"
            variant="outline"
            onPress={() => router.replace('/')}
            style={{ marginTop: 12 }}
          />
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ConfettiBurst />
      <View style={styles.iconWrap}>
        <Animated.View style={[styles.ring, ringStyle]} />
        <Animated.View entering={ZoomIn.duration(420)} style={[styles.icon, shadows.medium]}>
          <Ionicons name="checkmark" size={42} color={colors.primaryContrast} />
        </Animated.View>
      </View>
      <Animated.Text entering={FadeIn.delay(120)} style={styles.title}>
        Order Placed!
      </Animated.Text>
      <Animated.Text entering={FadeIn.delay(200)} style={styles.subtitle}>
        Order #{lastOrder.id} · {formatMoney(lastOrder.total)}
        {'\n'}
        {paymentMethodCaption(lastOrder.paymentLabel, {
          paid: lastOrder.paymentStatus === 'paid' || Boolean(lastOrder.transactionId),
          transactionId: lastOrder.transactionId,
        })}
      </Animated.Text>

      <Animated.View entering={FadeInDown.delay(240)} style={styles.receipt}>
        <GlassCard intensity="strong" style={styles.receiptCard}>
          <View style={styles.receiptRow}>
            <Text style={styles.receiptLabel}>Products</Text>
            <Text style={styles.receiptValue}>{formatMoney(lastOrder.productSubtotal ?? lastOrder.total)}</Text>
          </View>
          <View style={styles.receiptRow}>
            <Text style={styles.receiptLabel}>Delivery</Text>
            <Text style={styles.receiptValue}>{formatMoney(lastOrder.deliveryCharge ?? 0)}</Text>
          </View>
          <View style={styles.receiptRow}>
            <Text style={styles.receiptLabel}>Service</Text>
            <Text style={styles.receiptValue}>{formatMoney(lastOrder.serviceCharge ?? 0)}</Text>
          </View>
          {(lastOrder.bfpCharge ?? 0) > 0 ? (
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>BFP</Text>
              <Text style={styles.receiptValue}>{formatMoney(lastOrder.bfpCharge ?? 0)}</Text>
            </View>
          ) : null}
          <View style={styles.receiptRow}>
            <Text style={styles.receiptTotal}>Total</Text>
            <Text style={styles.receiptTotal}>{formatMoney(lastOrder.total)}</Text>
          </View>
        </GlassCard>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(280)} style={styles.actions}>
        <PrimaryButton
          label="Track Order"
          onPress={() =>
            router.replace(`/track-order?orderNumber=${encodeURIComponent(lastOrder.id)}`)
          }
        />
        {(lastOrder.relatedOrderIds ?? [])
          .filter((id) => id !== lastOrder.id)
          .map((id) => (
            <PrimaryButton
              key={id}
              label={`Track ${id}`}
              variant="outline"
              onPress={() => router.push(`/track-order?orderNumber=${encodeURIComponent(id)}`)}
              style={{ marginTop: 12 }}
            />
          ))}
        <PrimaryButton
          label="View receipt"
          variant="outline"
          onPress={() =>
            router.push(`/receipt?orderId=${encodeURIComponent(lastOrder.id)}`)
          }
          style={{ marginTop: 12 }}
        />
        <PrimaryButton
          label="Back to Home"
          variant="outline"
          onPress={() => router.replace('/')}
          style={{ marginTop: 12 }}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
  },
  iconWrap: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  ring: {
    position: 'absolute',
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  receipt: {
    width: '100%',
    marginTop: spacing.lg,
  },
  receiptCard: {
    gap: 8,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  receiptLabel: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  receiptValue: {
    color: colors.text,
    fontWeight: '600',
    fontSize: 13,
  },
  receiptTotal: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 15,
  },
  icon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    textAlign: 'center',
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    width: '100%',
    marginTop: spacing.xxxl,
  },
});
