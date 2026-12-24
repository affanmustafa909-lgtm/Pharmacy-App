import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { loadNotifications, markNotificationsRead } from '@/lib/api';
import type { AppNotification } from '@/types';
import { colors, radii, shadows, spacing } from '@/theme';

/** OTP lives only in the notification body from the backend — never in push `data`. */
function extractOtpFromBody(body: string): string | null {
  const labeled = body.match(/\b(?:code|otp)\s*(?:for\s+[A-Z0-9-]+\s+)?is\s+(\d{4,8})\b/i);
  if (labeled?.[1]) return labeled[1];
  const sixDigit = body.match(/\b(\d{6})\b/);
  return sixDigit?.[1] ?? null;
}

type ActivityBucket = 'orders' | 'prescriptions' | 'reminders' | 'scanner' | 'other';

function activityBucket(item: AppNotification): ActivityBucket {
  const type = item.type || '';
  const data = item.data || {};
  if (type === 'delivery_otp' || data.kind === 'delivery_otp' || type === 'order') return 'orders';
  if (typeof data.orderNumber === 'string' && data.orderNumber && !type.startsWith('scanner_')) {
    return 'orders';
  }
  if (type === 'reorder' || type === 'refill') return 'reminders';
  if (typeof data.prescriptionNumber === 'string' || type.includes('prescription')) {
    return 'prescriptions';
  }
  if (type.startsWith('scanner_') || type === 'product_review_status') return 'scanner';
  return 'other';
}

function typeLabel(type: string) {
  if (type === 'delivery_otp') return 'Delivery verification';
  if (type === 'order') return 'Order update';
  if (type === 'reorder' || type === 'refill') return 'Reminder';
  if (
    type === 'scanner_medicine_verified' ||
    type === 'scanner_medicine_rejected' ||
    type === 'scanner_needs_information' ||
    type === 'scanner_medicine_needs_info'
  ) {
    return 'Medicine review';
  }
  if (type === 'scanner_report_status' || type === 'scanner_report_update') return 'Report update';
  if (type === 'scanner_assistance_status' || type === 'scanner_assistance_update') {
    return 'Pharmacist assistance';
  }
  if (type === 'product_review_status') return 'Review update';
  return type || 'Notice';
}

function openNotification(item: AppNotification) {
  const data = item.data || {};
  const orderNumber = typeof data.orderNumber === 'string' ? data.orderNumber : '';

  if (item.type === 'delivery_otp' || data.kind === 'delivery_otp') {
    if (orderNumber) {
      router.push(`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`);
      return;
    }
    router.push('/orders');
    return;
  }

  if (item.type === 'reorder') {
    if (orderNumber) {
      router.push(`/reorder/${encodeURIComponent(orderNumber)}`);
    } else if (typeof data.productId === 'string' && data.productId) {
      router.push(`/product/${data.productId}`);
    } else {
      router.push('/reminders');
    }
    return;
  }

  if (orderNumber) {
    router.push(`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`);
    return;
  }
  if (item.type === 'product_review_status') {
    router.push('/reviews');
    return;
  }
  if (typeof data.prescriptionNumber === 'string') router.push('/prescriptions');
  else if (typeof data.productId === 'string') router.push(`/product/${data.productId}`);
  else if (item.type === 'scanner_assistance_status' || item.type === 'scanner_assistance_update') {
    router.push('/pharmacist-chat');
  } else if (item.type.startsWith('scanner_')) router.push('/scan-history');
  else if (item.type === 'refill') router.push('/reminders');
}

const QUICK_LINKS: Array<{ label: string; path: string }> = [
  { label: 'Orders', path: '/orders' },
  { label: 'Prescriptions', path: '/prescriptions' },
  { label: 'Reminders', path: '/reminders' },
  { label: 'Scan history', path: '/scan-history' },
];

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { refreshUnreadNotifications } = useApp();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<ActivityBucket | 'all'>('all');

  const refresh = useCallback(() => {
    setStatus('loading');
    setError('');
    void loadNotifications()
      .then((payload) => {
        setItems(payload.notifications);
        setUnreadCount(payload.unreadCount);
        setStatus('ready');
        void refreshUnreadNotifications(payload.unreadCount);
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not load notifications');
      });
  }, [refreshUnreadNotifications]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => activityBucket(item) === filter);
  }, [filter, items]);

  const counts = useMemo(() => {
    const next = { orders: 0, prescriptions: 0, reminders: 0, scanner: 0, other: 0 };
    for (const item of items) {
      next[activityBucket(item)] += 1;
    }
    return next;
  }, [items]);

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader
        title="Activity Center"
        right={
          unreadCount > 0 ? (
            <Pressable
              onPress={() => {
                void markNotificationsRead(undefined, true).then(refresh);
              }}
            >
              <Text style={styles.mark}>Mark all read</Text>
            </Pressable>
          ) : null
        }
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.hubIntro}>
          Orders, prescriptions, reminders and medicine updates from your Hera inbox. Push alerts
          stay off until Customer FCM is configured on the backend.
        </Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
          {QUICK_LINKS.map((link) => (
            <Pressable key={link.path} style={styles.quickChip} onPress={() => router.push(link.path)}>
              <Text style={styles.quickChipText}>{link.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {(
            [
              ['all', `All (${items.length})`],
              ['orders', `Orders (${counts.orders})`],
              ['prescriptions', `Rx (${counts.prescriptions})`],
              ['reminders', `Reminders (${counts.reminders})`],
              ['scanner', `Scanner (${counts.scanner})`],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              style={[styles.filterChip, filter === key && styles.filterChipOn]}
              onPress={() => setFilter(key)}
            >
              <Text style={[styles.filterChipText, filter === key && styles.filterChipTextOn]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {status === 'loading' ? <Text style={styles.meta}>Loading activity…</Text> : null}
        {status === 'error' ? (
          <View style={styles.stateBlock}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retry} onPress={refresh}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        {status === 'ready' && filtered.length === 0 ? (
          <Text style={styles.meta}>No activity in this category yet.</Text>
        ) : null}
        {status !== 'loading'
          ? filtered.map((item) => {
              const isOtp = item.type === 'delivery_otp' || item.data?.kind === 'delivery_otp';
              const otpFromBody = isOtp ? extractOtpFromBody(item.body) : null;
              const orderNumber =
                typeof item.data?.orderNumber === 'string' ? item.data.orderNumber : '';

              return (
                <Pressable
                  key={item.id}
                  style={[
                    styles.card,
                    shadows.soft,
                    !item.read && styles.unread,
                    isOtp && styles.otpCard,
                  ]}
                  onPress={() => {
                    void markNotificationsRead([item.id]).then(refresh);
                    openNotification(item);
                  }}
                >
                  <Text style={styles.type}>{typeLabel(item.type)}</Text>
                  <Text style={styles.title}>{item.title}</Text>
                  {isOtp && otpFromBody ? (
                    <>
                      <Text style={styles.otpHint}>
                        Share this code only with your Hera rider at the door
                        {orderNumber ? ` · Order ${orderNumber}` : ''}
                      </Text>
                      <Text
                        style={styles.otpCode}
                        accessibilityLabel={`Delivery code ${otpFromBody}`}
                      >
                        {otpFromBody}
                      </Text>
                      <Pressable
                        onPress={() => {
                          void Share.share({
                            message: otpFromBody,
                            title: 'Delivery OTP',
                          });
                        }}
                        style={styles.copyBtn}
                      >
                        <Text style={styles.copyText}>Share / copy code</Text>
                      </Pressable>
                      <Text style={styles.body}>{item.body}</Text>
                    </>
                  ) : (
                    <Text style={styles.body}>{item.body}</Text>
                  )}
                  <Text style={styles.meta}>{new Date(item.createdAt).toLocaleString()}</Text>
                </Pressable>
              );
            })
          : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, gap: 12, paddingBottom: 40 },
  hubIntro: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  quickRow: { gap: 8, paddingVertical: 2 },
  quickChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  quickChipText: { color: colors.text, fontWeight: '700', fontSize: 12 },
  filterRow: { gap: 8, paddingBottom: 4 },
  filterChip: {
    backgroundColor: colors.backgroundAlt || colors.background,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipOn: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  filterChipText: { color: colors.textSecondary, fontWeight: '600', fontSize: 12 },
  filterChipTextOn: { color: colors.accentDark },
  mark: { color: colors.accentDark, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg, gap: 4 },
  otpCard: { borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surface },
  unread: { borderWidth: 1, borderColor: colors.accent },
  type: { fontSize: 11, fontWeight: '700', color: colors.accentDark, textTransform: 'uppercase' },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  body: { color: colors.textSecondary, lineHeight: 20 },
  otpHint: { color: colors.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 4 },
  otpCode: {
    marginTop: 8,
    marginBottom: 4,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 6,
    color: colors.text,
  },
  copyBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accentSoft,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 6,
  },
  copyText: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  stateBlock: { gap: 10 },
  errorText: { color: colors.danger, fontWeight: '600' },
  retry: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
