import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import {
  loadNotificationPreferences,
  saveNotificationPreferences,
  type NotificationPreferences,
} from '@/lib/api';
import { refreshCustomerPushToken } from '@/lib/pushNotifications';
import { colors, radii, spacing } from '@/theme';

const ROWS: { key: keyof NotificationPreferences; label: string; hint: string }[] = [
  { key: 'orders', label: 'Orders and delivery', hint: 'Checkout, status, rider, and delivery updates' },
  { key: 'payments', label: 'Payments and refunds', hint: 'Payment recorded and refund updates' },
  { key: 'prescriptions', label: 'Prescriptions and pharmacist', hint: 'Review results and pharmacist replies' },
  { key: 'cabinet', label: 'Medicine cabinet', hint: 'Low-stock and restock alerts' },
  { key: 'reminders', label: 'Medicine reminders', hint: 'Dose and reorder reminders' },
  { key: 'scannerReviews', label: 'Scanner and safety', hint: 'Scan reviews and safety warnings' },
  { key: 'scannerAssistance', label: 'Pharmacist scan help', hint: 'Assistance request updates' },
  { key: 'scannerReports', label: 'Medicine information reports', hint: 'Report review updates' },
  { key: 'family', label: 'Family and caregivers', hint: 'Caregiver requests and access changes' },
  { key: 'subscriptions', label: 'Subscriptions and refills', hint: 'Approval, rejection, and refill requests' },
  { key: 'store', label: 'Pharmacy updates', hint: 'Store hours and availability for active orders' },
  { key: 'account', label: 'Account and security', hint: 'Password and sign-in changes' },
];

export default function NotificationSettingsScreen() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useApp();
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [pushNote, setPushNote] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [savingKey, setSavingKey] = useState<string>('');

  const refresh = useCallback(() => {
    setStatus('loading');
    setError('');
    void loadNotificationPreferences()
      .then((payload) => {
        setPrefs(payload.preferences);
        setPushNote(
          payload.push.customerFcmConfigured
            ? 'Push delivery uses Firebase Cloud Messaging when this device is registered.'
            : 'Inbox notifications stay available. Push delivery starts after Firebase credentials are configured.',
        );
        setStatus('ready');
        void refreshCustomerPushToken();
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not load notification preferences');
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated) refresh();
    }, [isAuthenticated, refresh]),
  );

  const toggle = (key: keyof NotificationPreferences, value: boolean) => {
    if (!prefs) return;
    const previous = prefs;
    setPrefs({ ...prefs, [key]: value });
    setSavingKey(key);
    void saveNotificationPreferences({ [key]: value })
      .then((payload) => setPrefs(payload.preferences))
      .catch((err: unknown) => {
        setPrefs(previous);
        setError(err instanceof Error ? err.message : 'Could not save preference');
      })
      .finally(() => setSavingKey(''));
  };

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title="Notification settings" />
      <ScrollView contentContainerStyle={styles.content}>
        {!isAuthenticated ? (
          <Text style={styles.meta}>Sign in to manage notification preferences.</Text>
        ) : null}
        {status === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
        {status === 'error' ? (
          <View style={styles.card}>
            <Text style={styles.error}>{error}</Text>
            <Pressable onPress={refresh}>
              <Text style={styles.link}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        {prefs
          ? ROWS.map((row) => (
              <View key={row.key} style={styles.card}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.label}>{row.label}</Text>
                  <Text style={styles.meta}>{row.hint}</Text>
                </View>
                <Switch
                  value={prefs[row.key] !== false}
                  onValueChange={(value) => toggle(row.key, value)}
                  disabled={savingKey === row.key}
                  trackColor={{ false: colors.border, true: colors.accentSoft }}
                  thumbColor={prefs[row.key] !== false ? colors.primary : colors.surface}
                />
              </View>
            ))
          : null}
        {pushNote ? <Text style={styles.note}>{pushNote}</Text> : null}
        {error && status === 'ready' ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, gap: 10, paddingBottom: 40 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: { fontSize: 15, fontWeight: '700', color: colors.text },
  meta: { color: colors.textSecondary, fontSize: 13, marginTop: 2, lineHeight: 18 },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 8 },
  error: { color: colors.danger, fontWeight: '600' },
  link: { color: colors.accentDark, fontWeight: '700', marginTop: 8 },
});
