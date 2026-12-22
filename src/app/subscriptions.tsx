import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import {
  loadPendingRefills,
  loadSubscriptions,
  type MedicineSubscription,
  type SubscriptionRefill,
} from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';

function statusLabel(status: string) {
  if (status === 'paused') return 'Paused';
  if (status === 'cancelled') return 'Cancelled';
  return 'Active';
}

export default function SubscriptionsScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<MedicineSubscription[]>([]);
  const [pending, setPending] = useState<SubscriptionRefill[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  const refresh = useCallback(() => {
    setStatus((current) => (current === 'ready' ? current : 'loading'));
    setError('');
    void Promise.all([loadSubscriptions(), loadPendingRefills()])
      .then(([subscriptions, refills]) => {
        setItems(subscriptions);
        setPending(refills);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not load subscriptions');
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <ScreenHeader title="Subscriptions" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.lead}>
          Weekly or monthly medicine refills. You approve every refill before checkout. Payment is never taken automatically.
        </Text>
        <Pressable style={styles.newBtn} onPress={() => router.push('/subscriptions/new')}>
          <Text style={styles.newBtnText}>New subscription</Text>
        </Pressable>
        {status === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {pending.length ? <Text style={styles.section}>Waiting for you</Text> : null}
        {pending.map((refill) => (
          <Pressable
            key={refill.id}
            style={[styles.card, shadows.soft]}
            onPress={() => router.push(`/subscriptions/${refill.subscriptionId}`)}
          >
            <View style={styles.row}>
              <Ionicons name="alert-circle-outline" size={20} color={colors.accentDark} />
              <Text style={styles.name}>{refill.subscriptionName || 'Refill approval'}</Text>
            </View>
            <Text style={styles.meta}>
              {refill.status === 'approved' ? 'Approved — continue to checkout' : 'Approve or reject this refill'}
            </Text>
          </Pressable>
        ))}

        <Text style={styles.section}>Your subscriptions</Text>
        {status === 'ready' && items.length === 0 ? (
          <Text style={styles.meta}>No subscriptions yet. Create one to schedule weekly or monthly refills.</Text>
        ) : null}
        {items.map((item) => (
          <Pressable
            key={item.id}
            style={[styles.card, shadows.soft]}
            onPress={() => router.push(`/subscriptions/${item.id}`)}
          >
            <View style={styles.row}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.badge}>{statusLabel(item.status)}</Text>
            </View>
            <Text style={styles.meta}>
              {item.frequency === 'weekly' ? 'Weekly' : 'Monthly'} · {item.items.length} medicine
              {item.items.length === 1 ? '' : 's'}
            </Text>
            <Text style={styles.meta}>Next refill {new Date(item.nextRefillAt).toLocaleDateString()}</Text>
            {item.pendingRefill ? (
              <Text style={styles.info}>A refill is waiting for your approval</Text>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, gap: spacing.md, paddingBottom: 40 },
  lead: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  section: { marginTop: 8, fontWeight: '700', color: colors.text, fontSize: 15 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontWeight: '700', color: colors.text, fontSize: 16 },
  badge: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
  meta: { color: colors.textSecondary, fontSize: 13 },
  info: { color: colors.accentDark, fontWeight: '600', fontSize: 13 },
  error: { color: colors.danger, fontWeight: '600', fontSize: 13 },
  newBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  newBtnText: { color: colors.primaryContrast, fontWeight: '700' },
});
