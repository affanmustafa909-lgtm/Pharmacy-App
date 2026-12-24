import { router } from '@/navigation/router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { getLanguage, setLanguage, t, type AppLanguage } from '@/i18n';
import {
  changePassword,
  loadNotificationPreferences,
  updateNotificationPreferences,
} from '@/lib/api';
import { colors, spacing } from '@/theme';

export default function AccountSettingsScreen() {
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, signOut } = useApp();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [lang, setLang] = useState<AppLanguage>(getLanguage());
  const [prefs, setPrefs] = useState({
    scannerAssistance: true,
    scannerReports: true,
    scannerReviews: true,
    prescriptions: true,
  });
  const [pushNote, setPushNote] = useState('');

  const refreshPrefs = useCallback(() => {
    if (!isAuthenticated) return;
    void loadNotificationPreferences()
      .then((payload) => {
        setPrefs({
          scannerAssistance: payload.preferences.scannerAssistance !== false,
          scannerReports: payload.preferences.scannerReports !== false,
          scannerReviews: payload.preferences.scannerReviews !== false,
          prescriptions: payload.preferences.prescriptions !== false,
        });
        setPushNote(payload.push?.note || t('settings.pushNote'));
        if (payload.preferredLanguage === 'en' || payload.preferredLanguage === 'ur') {
          setLang(payload.preferredLanguage);
        }
      })
      .catch(() => {
        setPushNote(t('settings.pushNote'));
      });
  }, [isAuthenticated]);

  useEffect(() => {
    refreshPrefs();
  }, [refreshPrefs]);

  if (!isAuthenticated) {
    return (
      <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <ScreenHeader title="Account settings" />
        <View style={styles.content}>
          <Text style={styles.meta}>Sign in to manage your password.</Text>
          <PrimaryButton
            label="Sign in"
            onPress={() => {
              void signOut();
            }}
          />
        </View>
      </View>
    );
  }

  const onSave = () => {
    setError('');
    setInfo('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setLoading(true);
    void changePassword({ currentPassword, newPassword })
      .then((result) => {
        setInfo(result.message || 'Password updated.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not update password');
      })
      .finally(() => setLoading(false));
  };

  const onLanguage = (next: AppLanguage) => {
    void setLanguage(next).then(() => {
      setLang(next);
      void updateNotificationPreferences({ preferredLanguage: next })
        .then(() => {
          Alert.alert(
            t('settings.language'),
            next === 'ur'
              ? 'اردو منتخب ہو گئی۔ کچھ اسکرینز پر RTL کے لیے ایپ دوبارہ کھولیں اگر ترتیب الٹی نظر آئے۔'
              : 'English selected. Restart the app if layout direction did not update.',
          );
        })
        .catch(() => undefined);
    });
  };

  const togglePref = (key: keyof typeof prefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    void updateNotificationPreferences({ preferences: next }).catch(() => refreshPrefs());
  };

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <ScreenHeader title="Account settings" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.section}>Signed in as</Text>
        <Text style={styles.name}>{user?.name}</Text>
        <Text style={styles.meta}>{user?.email}</Text>

        <Text style={[styles.section, { marginTop: 20 }]}>{t('settings.language')}</Text>
        <Text style={styles.meta}>{t('settings.languageHint')}</Text>
        <View style={styles.row}>
          {(['en', 'ur'] as const).map((code) => (
            <Pressable
              key={code}
              style={[styles.chip, lang === code && styles.chipOn]}
              onPress={() => onLanguage(code)}
            >
              <Text style={[styles.chipText, lang === code && styles.chipTextOn]}>
                {code === 'en' ? 'English' : 'اردو'}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.section, { marginTop: 20 }]}>{t('settings.notifications')}</Text>
        <Text style={styles.meta}>{pushNote || t('settings.pushNote')}</Text>
        {(
          [
            ['scannerAssistance', 'settings.assistance'],
            ['scannerReports', 'settings.reports'],
            ['scannerReviews', 'settings.reviews'],
            ['prescriptions', 'settings.prescriptions'],
          ] as const
        ).map(([key, labelKey]) => (
          <Pressable key={key} style={styles.prefRow} onPress={() => togglePref(key)}>
            <Text style={styles.prefLabel}>{t(labelKey)}</Text>
            <Text style={styles.prefValue}>{prefs[key] ? 'On' : 'Off'}</Text>
          </Pressable>
        ))}

        <Text style={[styles.section, { marginTop: 20 }]}>Change password</Text>
        <Text style={styles.label}>Current password</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          value={currentPassword}
          onChangeText={setCurrentPassword}
          placeholder="Current password"
          placeholderTextColor={colors.textMuted}
        />
        <Text style={styles.label}>New password</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder="8+ characters"
          placeholderTextColor={colors.textMuted}
        />
        <Text style={styles.label}>Confirm new password</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Repeat new password"
          placeholderTextColor={colors.textMuted}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {info ? <Text style={styles.info}>{info}</Text> : null}
        <PrimaryButton label="Update password" loading={loading} disabled={loading} onPress={onSave} />
        <Pressable onPress={() => router.back()} style={{ marginTop: 12 }}>
          <Text style={styles.link}>Back to profile</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, gap: 8, paddingBottom: 40 },
  section: { color: colors.textSecondary, fontWeight: '600', marginBottom: 4 },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
  meta: { color: colors.textSecondary, marginBottom: 4, lineHeight: 18 },
  label: { fontWeight: '600', color: colors.text, fontSize: 13, marginTop: 8 },
  input: {
    height: 48,
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    color: colors.text,
  },
  error: { color: colors.danger, fontWeight: '600', marginTop: 4 },
  info: { color: colors.accentDark, fontWeight: '600', marginTop: 4 },
  link: { color: colors.accent, fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8, marginTop: 6 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.accentDark, borderColor: colors.accentDark },
  chipText: { color: colors.text, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  prefRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  prefLabel: { color: colors.text, flex: 1, paddingRight: 12 },
  prefValue: { color: colors.accentDark, fontWeight: '700' },
});
