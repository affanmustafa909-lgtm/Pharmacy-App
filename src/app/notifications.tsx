import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { loadNotifications, markNotificationsRead } from '@/lib/api';
import { subscribeInboxSync } from '@/lib/notificationPopup';
import { openNotificationTarget } from '@/lib/notificationNavigation';
import type { AppNotification } from '@/types';
import { colors, radii, shadows, spacing } from '@/theme';

type Filter = 'all' | 'unread';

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
  if (type.startsWith('subscription_refill')) return 'Subscription refill';
  if (type.startsWith('prescription') || type === 'pharmacist_message') return 'Prescription';
  if (type === 'payment' || type === 'refund') return 'Payment';
  if (type === 'low_stock' || type === 'stock' || type === 'cabinet') return 'Medicine cabinet';
  if (type === 'reminder') return 'Medicine reminder';
  if (type.startsWith('caregiver') || type.startsWith('family')) return 'Family';
  if (type === 'scan_safety' || type.startsWith('scanner_')) return 'Scanner';
  if (type === 'store') return 'Pharmacy';
  if (type === 'security' || type === 'account') return 'Account';
  if (type === 'message') return 'Message';
  return type ? type.replace(/_/g, ' ') : 'Notice';
}

function typeIcon(type: string): React.ComponentProps<typeof Ionicons>['name'] {
  if (type === 'delivery_otp') return 'key-outline';
  if (type === 'order') return 'cube-outline';
  if (type === 'reorder' || type === 'refill') return 'alarm-outline';
  if (type.startsWith('subscription_refill')) return 'repeat-outline';
  if (type.startsWith('prescription') || type === 'pharmacist_message') return 'document-text-outline';
  if (type === 'payment' || type === 'refund') return 'card-outline';
  if (type === 'low_stock' || type === 'stock' || type === 'cabinet') return 'medkit-outline';
  if (type === 'reminder') return 'alarm-outline';
  if (type.startsWith('caregiver') || type.startsWith('family')) return 'people-outline';
  if (type === 'scan_safety' || type.startsWith('scanner_')) return 'scan-outline';
  if (type === 'store') return 'business-outline';
  if (type === 'security' || type === 'account') return 'shield-checkmark-outline';
  if (type === 'message') return 'chatbubble-outline';
  return 'notifications-outline';
}

function timeLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} hr ago`;
  return date.toLocaleString();
}

function openNotification(item: AppNotification) {
  openNotificationTarget(item);
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { refreshUnreadNotifications } = useApp();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  const refresh = useCallback(() => {
    setStatus((current) => (current === 'ready' ? current : 'loading'));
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

  React.useEffect(() => subscribeInboxSync(() => refresh()), [refresh]);

  const visible = useMemo(
    () => (filter === 'unread' ? items.filter((item) => !item.read) : items),
    [filter, items],
  );

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title="Notifications" />
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={() => router.push('/notification-settings')} style={styles.settingsLink}>
          <Text style={styles.mark}>Notification settings</Text>
        </Pressable>
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Ionicons name="notifications" size={22} color={colors.primaryContrast} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>
              {unreadCount > 0 ? `${unreadCount} unread` : 'You are up to date'}
            </Text>
            <Text style={styles.heroMeta}>Order updates, refill approvals, and delivery codes stay here.</Text>
          </View>
          {unreadCount > 0 ? (
            <Pressable
              onPress={() => {
                void markNotificationsRead(undefined, true).then(refresh);
              }}
            >
              <Text style={styles.mark}>Read all</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filters}>
          {(['all', 'unread'] as const).map((value) => (
            <Pressable
              key={value}
              style={[styles.chip, filter === value && styles.chipOn]}
              onPress={() => setFilter(value)}
            >
              <Text style={[styles.chipText, filter === value && styles.chipTextOn]}>
                {value === 'all' ? 'All' : 'Unread'}
              </Text>
            </Pressable>
          ))}
        </View>

        {status === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
        {status === 'error' ? (
          <View style={styles.stateBlock}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retry} onPress={refresh}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        {status === 'ready' && visible.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="notifications-off-outline" size={28} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>{filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}</Text>
            <Text style={styles.meta}>When the pharmacy sends an update, it will appear here.</Text>
          </View>
        ) : null}
        {status !== 'loading'
          ? visible.map((item) => {
              const isOtp = item.type === 'delivery_otp' || item.data?.kind === 'delivery_otp';
              const otpFromBody = isOtp ? extractOtpFromBody(item.body) : null;
              const orderNumber =
                typeof item.data?.orderNumber === 'string' ? item.data.orderNumber : '';

              return (
                <Pressable
                  key={item.id}
                  style={[styles.card, shadows.soft, !item.read && styles.unread, isOtp && styles.otpCard]}
                  onPress={() => {
                    void markNotificationsRead([item.id]).then(refresh);
                    openNotification(item);
                  }}
                >
                  <View style={styles.cardTop}>
                    <View style={[styles.iconWrap, !item.read && styles.iconWrapUnread]}>
                      <Ionicons name={typeIcon(item.type)} size={18} color={colors.accentDark} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.type}>{typeLabel(item.type)}</Text>
                      <Text style={styles.title}>{item.title}</Text>
                    </View>
                    {!item.read ? <View style={styles.dot} /> : null}
                  </View>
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
                  <Text style={styles.meta}>{timeLabel(item.createdAt)}</Text>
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
  settingsLink: { alignSelf: 'flex-end' },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.xl,
    padding: spacing.lg,
  },
  heroIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  heroMeta: { color: colors.textSecondary, fontSize: 13, marginTop: 2, lineHeight: 18 },
  filters: { flexDirection: 'row', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  chipText: { color: colors.textSecondary, fontWeight: '700' },
  chipTextOn: { color: colors.accentDark },
  card: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg, gap: 8 },
  otpCard: { borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surface },
  unread: { borderWidth: 1, borderColor: colors.accent },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.backgroundAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapUnread: { backgroundColor: colors.accentSoft },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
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
  empty: {
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xl,
  },
  emptyTitle: { fontWeight: '700', color: colors.text, fontSize: 16 },
});
