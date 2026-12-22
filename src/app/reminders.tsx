import { router } from '@/navigation/router';
import { RouteProp, useRoute } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import type { RootStackParamList } from '@/navigation/types';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import {
  completeReminder,
  createReminder,
  createReorderReminder,
  deleteReminder,
  loadReminderPreferences,
  loadReminders,
  snoozeReminder,
  toggleReminder,
  updateReminder,
  updateReminderPreferences,
} from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';
import type { Reminder } from '@/types';

const INTERVAL_OPTIONS = [
  { label: '7 days', days: 7 },
  { label: '14 days', days: 14 },
  { label: '30 days', days: 30 },
  { label: '60 days', days: 60 },
];

export default function RemindersScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'Reminders'>>();
  const familyMemberId = route.params?.familyMemberId;
  const familyMemberName = route.params?.familyMemberName;
  const isCaregiver = route.params?.isCaregiver === true;
  const canManageReminders =
    !isCaregiver || route.params?.canManageReminders === true;
  const [items, setItems] = useState<Reminder[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [medicine, setMedicine] = useState('');
  const [time, setTime] = useState('8:00 AM');
  const [frequency, setFrequency] = useState('Once daily');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reorderMedicine, setReorderMedicine] = useState('');
  const [intervalDays, setIntervalDays] = useState(30);
  const [reorderRemindersEnabled, setReorderRemindersEnabled] = useState(true);
  const [prefsLoading, setPrefsLoading] = useState(true);

  const refresh = () => {
    if (!canManageReminders) {
      setItems([]);
      setStatus('ready');
      return;
    }

    setStatus('loading');
    setError('');
    void loadReminders(familyMemberId)
      .then((next) => {
        setItems(next);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not load reminders');
      });
  };

  useEffect(() => {
    refresh();

    if (isCaregiver) {
      setPrefsLoading(false);
      return;
    }

    setPrefsLoading(true);
    void loadReminderPreferences()
      .then((prefs) => setReorderRemindersEnabled(prefs.reorderRemindersEnabled))
      .catch(() => setReorderRemindersEnabled(true))
      .finally(() => setPrefsLoading(false));
  }, []);

  if (isCaregiver && !canManageReminders) {
    return (
      <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
        <ScreenHeader
          title={familyMemberName ? familyMemberName + ' reminders' : 'Reminders'}
        />
        <View style={styles.content}>
          <Text style={styles.error}>
            You do not have permission to view or manage this family member's reminders.
          </Text>
        </View>
      </View>
    );
  }

  const doseItems = items.filter((item) => (item.kind || 'dose') !== 'reorder');
  const reorderItems = items.filter((item) => item.kind === 'reorder');

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <ScreenHeader
        title={familyMemberName ? familyMemberName + ' reminders' : 'Reminders'}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {!isCaregiver ? (
        <View style={[styles.form, shadows.soft]}>
          <Text style={styles.formTitle}>Reorder reminder notifications</Text>
          <View style={styles.prefRow}>
            <Text style={styles.meta}>In-app “time to reorder” alerts</Text>
            <Switch
              value={reorderRemindersEnabled}
              disabled={prefsLoading}
              onValueChange={(value) => {
                setReorderRemindersEnabled(value);
                void updateReminderPreferences({ reorderRemindersEnabled: value })
                  .then(() =>
                    setMessage(
                      value
                        ? 'Reorder reminders enabled.'
                        : 'Reorder reminders disabled. Other alerts are unchanged.',
                    ),
                  )
                  .catch((err: unknown) => {
                    setReorderRemindersEnabled(!value);
                    setError(err instanceof Error ? err.message : 'Could not save preference');
                  });
              }}
              trackColor={{ true: colors.accent, false: '#D1D1D6' }}
            />
          </View>
        </View>
        ) : null}

        <View style={[styles.form, shadows.soft]}>
          <Text style={styles.formTitle}>Remind me to reorder</Text>
          <TextInput
            style={styles.input}
            value={reorderMedicine}
            onChangeText={setReorderMedicine}
            placeholder="Product or medicine name"
            placeholderTextColor={colors.textMuted}
          />
          <View style={styles.chipRow}>
            {INTERVAL_OPTIONS.map((option) => (
              <Pressable
                key={option.days}
                style={[styles.chip, intervalDays === option.days && styles.chipOn]}
                onPress={() => setIntervalDays(option.days)}
              >
                <Text style={[styles.chipText, intervalDays === option.days && styles.chipTextOn]}>
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            style={styles.saveBtn}
            onPress={() => {
              if (!reorderMedicine.trim()) return;
              const due = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000);
              void createReorderReminder({
                medicine: reorderMedicine.trim(),
                intervalDays,
                dueAt: due.toISOString(),
                familyMemberId,
              })
                .then(() => {
                  setReorderMedicine('');
                  setMessage(`Reorder reminder set for ${intervalDays} days.`);
                  refresh();
                })
                .catch((err: unknown) =>
                  setError(err instanceof Error ? err.message : 'Could not create reorder reminder'),
                );
            }}
          >
            <Text style={styles.saveText}>Add reorder reminder</Text>
          </Pressable>
        </View>

        <View style={[styles.form, shadows.soft]}>
          <Text style={styles.formTitle}>{editingId ? 'Edit dose reminder' : 'New dose reminder'}</Text>
          <TextInput
            style={styles.input}
            value={medicine}
            onChangeText={setMedicine}
            placeholder="Medicine name"
            placeholderTextColor={colors.textMuted}
          />
          <TextInput
            style={styles.input}
            value={time}
            onChangeText={setTime}
            placeholder="Time"
            placeholderTextColor={colors.textMuted}
          />
          <TextInput
            style={styles.input}
            value={frequency}
            onChangeText={setFrequency}
            placeholder="Frequency"
            placeholderTextColor={colors.textMuted}
          />
          <Pressable
            style={styles.saveBtn}
            onPress={() => {
              if (!medicine.trim()) return;
              const payload = {
                medicine: medicine.trim(),
                time: time.trim() || '8:00 AM',
                frequency: frequency.trim() || 'Once daily',
                familyMemberId,
              };
              const action = editingId
                ? updateReminder(editingId, payload)
                : createReminder(payload);
              void action
                .then(() => {
                  setMedicine('');
                  setEditingId(null);
                  refresh();
                })
                .catch((err: unknown) =>
                  setError(err instanceof Error ? err.message : 'Could not save reminder'),
                );
            }}
          >
            <Text style={styles.saveText}>{editingId ? 'Save changes' : 'Add dose reminder'}</Text>
          </Pressable>
        </View>

        {message ? <Text style={styles.info}>{message}</Text> : null}
        {status === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
        {status === 'error' || error ? <Text style={styles.error}>{error}</Text> : null}

        {reorderItems.length > 0 ? <Text style={styles.section}>Reorder reminders</Text> : null}
        {reorderItems.map((item) => (
          <View key={item.id} style={[styles.card, shadows.soft]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.medicine}</Text>
              <Text style={styles.meta}>
                {item.frequency}
                {item.nextFireAt ? ` · next ${new Date(item.nextFireAt).toLocaleString()}` : ''}
                {item.snoozedUntil ? ` · snoozed until ${new Date(item.snoozedUntil).toLocaleString()}` : ''}
              </Text>
              <View style={styles.actions}>
                <Pressable onPress={() => void snoozeReminder(item.id, 4).then(refresh)}>
                  <Text style={styles.link}>Snooze 4h</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void completeReminder(item.id)
                      .then(() => {
                        setMessage('Reorder reminder completed.');
                        refresh();
                      })
                      .catch((err: unknown) =>
                        setError(err instanceof Error ? err.message : 'Could not complete reminder'),
                      );
                  }}
                >
                  <Text style={styles.link}>Complete</Text>
                </Pressable>
                {item.productId ? (
                  <Pressable onPress={() => router.push(`/product/${item.productId}`)}>
                    <Text style={styles.link}>Open product</Text>
                  </Pressable>
                ) : null}
                {item.orderNumber ? (
                  <Pressable
                    onPress={() =>
                      router.push(`/reorder/${encodeURIComponent(item.orderNumber || '')}`)
                    }
                  >
                    <Text style={styles.link}>Reorder</Text>
                  </Pressable>
                ) : (
                  <Pressable onPress={() => router.push('/orders')}>
                    <Text style={styles.link}>Orders</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => void deleteReminder(item.id).then(refresh)}>
                  <Text style={[styles.link, { color: colors.danger }]}>Delete</Text>
                </Pressable>
              </View>
            </View>
            <Switch
              value={item.enabled}
              onValueChange={() => {
                void toggleReminder(item.id)
                  .then((updated) => {
                    setItems((prev) =>
                      prev.map((reminder) =>
                        reminder.id === item.id ? { ...reminder, enabled: updated.enabled } : reminder,
                      ),
                    );
                  })
                  .catch((err: unknown) =>
                    setError(err instanceof Error ? err.message : 'Could not update the reminder'),
                  );
              }}
              trackColor={{ true: colors.accent, false: '#D1D1D6' }}
            />
          </View>
        ))}

        <Text style={styles.section}>Dose reminders</Text>
        {status === 'ready' && doseItems.length === 0 && reorderItems.length === 0 ? (
          <Text style={styles.meta}>No reminders yet.</Text>
        ) : null}
        {doseItems.map((item) => (
          <View key={item.id} style={[styles.card, shadows.soft]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.medicine}</Text>
              <Text style={styles.meta}>
                {item.time} · {item.frequency}
                {item.snoozedUntil ? ` · snoozed until ${new Date(item.snoozedUntil).toLocaleString()}` : ''}
              </Text>
              <View style={styles.actions}>
                <Pressable
                  onPress={() => {
                    setEditingId(item.id);
                    setMedicine(item.medicine);
                    setTime(item.time);
                    setFrequency(item.frequency);
                  }}
                >
                  <Text style={styles.link}>Edit</Text>
                </Pressable>
                <Pressable onPress={() => void snoozeReminder(item.id, 4).then(refresh)}>
                  <Text style={styles.link}>Snooze 4h</Text>
                </Pressable>
                {item.productId ? (
                  <Pressable onPress={() => router.push(`/product/${item.productId}`)}>
                    <Text style={styles.link}>Open product</Text>
                  </Pressable>
                ) : null}
                {item.orderNumber ? (
                  <Pressable onPress={() => router.push('/orders')}>
                    <Text style={styles.link}>Past order</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => void deleteReminder(item.id).then(refresh)}>
                  <Text style={[styles.link, { color: colors.danger }]}>Delete</Text>
                </Pressable>
              </View>
            </View>
            <Switch
              value={item.enabled}
              onValueChange={() => {
                void toggleReminder(item.id)
                  .then((updated) => {
                    setItems((prev) =>
                      prev.map((reminder) =>
                        reminder.id === item.id ? { ...reminder, enabled: updated.enabled } : reminder,
                      ),
                    );
                  })
                  .catch((err: unknown) =>
                    setError(err instanceof Error ? err.message : 'Could not update the reminder'),
                  );
              }}
              trackColor={{ true: colors.accent, false: '#D1D1D6' }}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, gap: spacing.md, paddingBottom: 40 },
  form: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg, gap: 10 },
  formTitle: { fontWeight: '700', color: colors.text },
  prefRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipOn: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  chipText: { color: colors.textSecondary, fontWeight: '600', fontSize: 12 },
  chipTextOn: { color: colors.accentDark },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveText: { color: colors.primaryContrast, fontWeight: '700' },
  section: { marginTop: 8, fontWeight: '700', color: colors.text, fontSize: 15 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: 12,
  },
  name: { fontWeight: '700', color: colors.text, fontSize: 16 },
  meta: { marginTop: 4, color: colors.textSecondary, fontSize: 13, flex: 1 },
  info: { color: colors.accentDark, fontWeight: '600', fontSize: 13 },
  error: { color: colors.danger, fontWeight: '600', fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  link: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
});
