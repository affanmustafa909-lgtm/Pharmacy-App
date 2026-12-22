import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import { router } from '@/navigation/router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import {
  approveSubscriptionRefill,
  cancelSubscription,
  loadSubscription,
  loadSubscriptionRefills,
  pauseSubscription,
  rejectSubscriptionRefill,
  resumeSubscription,
  type MedicineSubscription,
  type SubscriptionRefill,
} from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { savePendingRefillId } from '@/lib/pendingRefill';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radii, shadows, spacing } from '@/theme';

export default function SubscriptionDetailScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'SubscriptionDetail'>>();
  const { replaceCart, setSelectedAddressId, rememberProducts } = useApp();
  const [item, setItem] = useState<MedicineSubscription | null>(null);
  const [history, setHistory] = useState<SubscriptionRefill[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    setStatus((current) => (current === 'ready' ? current : 'loading'));
    setError('');
    void Promise.all([loadSubscription(route.params.id), loadSubscriptionRefills(route.params.id)])
      .then(([subscription, refills]) => {
        setItem(subscription);
        setHistory(refills);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not load subscription');
      });
  }, [route.params.id]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update subscription');
    } finally {
      setBusy(false);
    }
  };

  const approve = async (refillId: string) => {
    setBusy(true);
    setError('');
    try {
      const result = await approveSubscriptionRefill(refillId);
      if (!result.checkout.items.length) {
        throw new Error('This refill has no medicines to checkout');
      }
      replaceCart(result.checkout.items);
      rememberProducts(
        result.refill.items.map((row) => ({
          id: row.productId,
          name: row.name || 'Medicine',
          brand: '',
          price: row.price ?? 0,
          unitLabel: '',
          packSize: '',
          description: '',
          longDescription: '',
          category: '',
          inStock: row.inStock !== false,
          cardTone: 'mint' as const,
          bottleTone: colors.accent,
          storeId: row.storeId,
          storeName: row.storeName,
          rxRequired: row.rxRequired,
        })),
      );
      if (result.checkout.addressId) setSelectedAddressId(result.checkout.addressId);
      await savePendingRefillId(result.checkout.refillId);
      router.push('/checkout');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not approve refill');
    } finally {
      setBusy(false);
    }
  };

  const pending = history.find((row) => row.status === 'pending_approval' || row.status === 'approved');

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <ScreenHeader title={item?.name || 'Subscription'} />
      <ScrollView contentContainerStyle={styles.content}>
        {status === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {item ? (
          <>
            <View style={[styles.card, shadows.soft]}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>
                {item.frequency === 'weekly' ? 'Weekly' : 'Monthly'} · {item.status}
              </Text>
              <Text style={styles.meta}>Next refill {new Date(item.nextRefillAt).toLocaleDateString()}</Text>
              <Text style={styles.meta}>
                {item.address ? `${item.address.label}: ${item.address.line}` : 'No delivery address'}
              </Text>
            </View>

            <Text style={styles.section}>Medicines</Text>
            {item.items.map((row) => (
              <View key={row.productId} style={[styles.card, shadows.soft]}>
                <Text style={styles.name}>{row.name}</Text>
                <Text style={styles.meta}>
                  Qty {row.quantity} · {formatMoney(row.price)} · {row.storeName}
                </Text>
              </View>
            ))}

            {pending ? (
              <View style={[styles.card, shadows.soft]}>
                <Text style={styles.section}>Refill approval</Text>
                <Text style={styles.meta}>
                  Review this refill, then approve to continue to the existing checkout. Payment is not taken until you
                  complete checkout.
                </Text>
                {pending.items.map((row) => (
                  <Text key={row.productId} style={styles.meta}>
                    {row.name || 'Medicine'} × {row.quantity}
                  </Text>
                ))}
                <View style={styles.actions}>
                  {pending.status === 'pending_approval' ? (
                    <Pressable style={styles.primary} disabled={busy} onPress={() => void approve(pending.id)}>
                      <Text style={styles.primaryText}>Approve and checkout</Text>
                    </Pressable>
                  ) : (
                    <Pressable style={styles.primary} disabled={busy} onPress={() => void approve(pending.id)}>
                      <Text style={styles.primaryText}>Continue to checkout</Text>
                    </Pressable>
                  )}
                  <Pressable
                    style={styles.secondary}
                    disabled={busy}
                    onPress={() => void run(async () => { await rejectSubscriptionRefill(pending.id); })}
                  >
                    <Text style={styles.secondaryText}>Reject refill</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {item.status !== 'cancelled' ? (
              <View style={styles.actions}>
                <Pressable style={styles.secondary} onPress={() => router.push(`/subscriptions/${item.id}/edit`)}>
                  <Text style={styles.secondaryText}>Edit</Text>
                </Pressable>
                {item.status === 'active' ? (
                  <Pressable
                    style={styles.secondary}
                    disabled={busy}
                    onPress={() => void run(async () => { await pauseSubscription(item.id); })}
                  >
                    <Text style={styles.secondaryText}>Pause</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    style={styles.secondary}
                    disabled={busy}
                    onPress={() => void run(async () => { await resumeSubscription(item.id); })}
                  >
                    <Text style={styles.secondaryText}>Resume</Text>
                  </Pressable>
                )}
                <Pressable
                  style={styles.secondary}
                  disabled={busy}
                  onPress={() => void run(async () => { await cancelSubscription(item.id); })}
                >
                  <Text style={[styles.secondaryText, { color: colors.danger }]}>Cancel</Text>
                </Pressable>
              </View>
            ) : null}

            <Text style={styles.section}>Refill history</Text>
            {history.length === 0 ? <Text style={styles.meta}>No refills yet.</Text> : null}
            {history.map((row) => (
              <View key={row.id} style={[styles.card, shadows.soft]}>
                <Text style={styles.name}>{row.status.replace('_', ' ')}</Text>
                <Text style={styles.meta}>{new Date(row.createdAt).toLocaleString()}</Text>
                {row.orderNumber ? (
                  <Pressable onPress={() => router.push(`/track-order?orderNumber=${encodeURIComponent(row.orderNumber)}`)}>
                    <Text style={styles.link}>Order {row.orderNumber}</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, gap: spacing.md, paddingBottom: 40 },
  card: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg, gap: 6 },
  name: { fontWeight: '700', color: colors.text, fontSize: 16 },
  meta: { color: colors.textSecondary, fontSize: 13 },
  section: { marginTop: 4, fontWeight: '700', color: colors.text, fontSize: 15 },
  error: { color: colors.danger, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  primaryText: { color: colors.primaryContrast, fontWeight: '700' },
  secondary: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.surface,
  },
  secondaryText: { color: colors.accentDark, fontWeight: '700' },
  link: { color: colors.accentDark, fontWeight: '700', marginTop: 4 },
});
