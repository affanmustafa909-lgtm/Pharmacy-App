import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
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

function typeLabel(type: string) {
  if (type === 'delivery_otp') return 'Delivery verification';
  if (type === 'order') return 'Order update';
  if (type === 'reorder' || type === 'refill') return 'Reminder';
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
  if (typeof data.prescriptionNumber === 'string') router.push('/prescriptions');
  else if (typeof data.productId === 'string') router.push(`/product/${data.productId}`);
  else if (item.type === 'refill') router.push('/reminders');
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { refreshUnreadNotifications } = useApp();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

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

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader
        title="Notifications"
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
        {status === 'loading' ? <Text style={styles.meta}>Loading notifications…</Text> : null}
        {status === 'error' ? (
          <View style={styles.stateBlock}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retry} onPress={refresh}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        {status === 'ready' && items.length === 0 ? (
          <Text style={styles.meta}>No notifications yet.</Text>
        ) : null}
        {status !== 'loading'
          ? items.map((item) => {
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
                      <Text style={styles.otpCode} accessibilityLabel={`Delivery code ${otpFromBody}`}>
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
