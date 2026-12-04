import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CapsuleHero } from '@/components/CapsuleHero';
import { PrimaryButton } from '@/components/PrimaryButton';
import { forgotPassword, resetPassword, type ApiError } from '@/lib/api';
import { loadAuthProviders, type AuthProviders } from '@/lib/authProviders';
import type { AuthStackParamList } from '@/navigation/types';
import { colors, typography } from '@/theme';

type Mode = 'forgot' | 'reset';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldErrors = {
  email?: string;
  password?: string;
  code?: string;
};

/**
 * Preserved remote forgot/reset password flow.
 * Primary sign-in / sign-up remain on dedicated local screens.
 */
export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList>>();
  const route = useRoute<RouteProp<AuthStackParamList, 'ForgotPassword'>>();

  const [mode, setMode] = useState<Mode>('forgot');
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [providers, setProviders] = useState<AuthProviders>({
    password: true,
    google: false,
    apple: false,
  });

  useEffect(() => {
    void loadAuthProviders().then(setProviders);
  }, []);

  useEffect(() => {
    if (!otpExpiresAt) {
      setOtpSecondsLeft(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((otpExpiresAt - Date.now()) / 1000));
      setOtpSecondsLeft(left);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [otpExpiresAt]);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      next.email = 'Email is required.';
    } else if (!EMAIL_RE.test(trimmedEmail)) {
      next.email = 'Enter a valid email address.';
    }
    if (mode === 'reset') {
      if (!code.trim()) next.code = 'Enter the 6-digit code from your email.';
      if (!password) next.password = 'Password is required.';
      else if (password.length < 8) next.password = 'Password must be at least 8 characters.';
    }
    return next;
  };

  const finish = async () => {
    if (loading) return;
    const nextErrors = validate();
    setFieldErrors(nextErrors);
    setError('');
    setInfo('');
    if (Object.keys(nextErrors).length > 0) return;

    setLoading(true);
    try {
      if (mode === 'forgot') {
        const result = await forgotPassword(email.trim());
        const minutes = result.expiresInMinutes ?? 15;
        setOtpExpiresAt(Date.now() + minutes * 60 * 1000);
        setInfo(
          __DEV__ && result.devCode
            ? `${result.message} Dev code: ${result.devCode}`
            : `${result.message} Code expires in ${minutes} minutes.`,
        );
        setMode('reset');
        return;
      }
      if (otpExpiresAt && Date.now() > otpExpiresAt) {
        setError('Reset code expired. Request a new code.');
        return;
      }
      await resetPassword({ email: email.trim(), code: code.trim(), password });
      setInfo('Password updated. Sign in with your new password.');
      setPassword('');
      setCode('');
      setOtpExpiresAt(null);
      navigation.navigate('SignIn');
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (mode === 'reset' && /invalid or expired/i.test(apiErr.message || '')) {
        setError('Reset code is invalid or expired. Request a new code.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not complete that request');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
    >
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable style={styles.backBtn} onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
          <Text style={styles.backText}>Back</Text>
        </Pressable>
        <Text style={styles.wordmark}>Hera</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 16 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <Text style={styles.title}>{mode === 'forgot' ? 'Forgot password' : 'Set a new password'}</Text>
        <Text style={styles.subtitle}>
          {mode === 'forgot'
            ? 'We will email a one-time code that expires in 15 minutes.'
            : 'Enter the code and choose a new password.'}
        </Text>

        <CapsuleHero />

        {!providers.password ? (
          <Text style={styles.info}>Password reset is currently unavailable for this build.</Text>
        ) : null}

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={[styles.input, fieldErrors.email ? styles.inputError : null]}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          placeholder="you@email.com"
          placeholderTextColor={colors.textMuted}
          editable={mode === 'forgot'}
        />
        {fieldErrors.email ? <Text style={styles.fieldError}>{fieldErrors.email}</Text> : null}

        {mode === 'reset' ? (
          <>
            <Text style={styles.label}>Reset code</Text>
            <TextInput
              style={[styles.input, fieldErrors.code ? styles.inputError : null]}
              keyboardType="number-pad"
              value={code}
              onChangeText={setCode}
              placeholder="6-digit code"
              placeholderTextColor={colors.textMuted}
            />
            {fieldErrors.code ? <Text style={styles.fieldError}>{fieldErrors.code}</Text> : null}
            {otpSecondsLeft > 0 ? (
              <Text style={styles.meta}>Code expires in {otpSecondsLeft}s</Text>
            ) : null}

            <Text style={styles.label}>New password</Text>
            <View style={styles.passwordRow}>
              <TextInput
                style={[styles.input, styles.passwordInput, fieldErrors.password ? styles.inputError : null]}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
                placeholder="8+ characters"
                placeholderTextColor={colors.textMuted}
              />
              <Pressable style={styles.eyeBtn} onPress={() => setShowPassword((v) => !v)}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.text} />
              </Pressable>
            </View>
            {fieldErrors.password ? <Text style={styles.fieldError}>{fieldErrors.password}</Text> : null}
          </>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {info ? <Text style={styles.info}>{info}</Text> : null}

        <PrimaryButton
          label={mode === 'forgot' ? 'Send reset code' : 'Update password'}
          loading={loading}
          disabled={loading || !providers.password}
          onPress={() => {
            void finish();
          }}
        />

        {mode === 'reset' ? (
          <Pressable
            style={{ marginTop: 12 }}
            onPress={() => {
              setMode('forgot');
              setCode('');
              setPassword('');
              setOtpExpiresAt(null);
              setError('');
              setInfo('');
            }}
          >
            <Text style={styles.link}>Request a new code</Text>
          </Pressable>
        ) : (
          <Pressable style={{ marginTop: 12 }} onPress={() => navigation.navigate('SignIn')}>
            <Text style={styles.link}>Back to sign in</Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 72 },
  backText: { color: colors.text, fontWeight: '600' },
  wordmark: { ...typography.hero, fontSize: 22 },
  headerSpacer: { minWidth: 72 },
  content: { paddingHorizontal: 24, paddingTop: 12, gap: 8 },
  title: { ...typography.hero, fontSize: 28, marginBottom: 4 },
  subtitle: { color: colors.textSecondary, marginBottom: 8, lineHeight: 20 },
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
  inputError: { borderColor: colors.danger },
  passwordRow: { position: 'relative', justifyContent: 'center' },
  passwordInput: { paddingRight: 44 },
  eyeBtn: { position: 'absolute', right: 12, height: 48, justifyContent: 'center' },
  fieldError: { color: colors.danger, fontSize: 12 },
  error: { color: colors.danger, fontWeight: '600', marginTop: 4 },
  info: { color: colors.accentDark, marginTop: 4 },
  meta: { color: colors.textSecondary, fontSize: 12 },
  link: { color: colors.accentDark, fontWeight: '700', textAlign: 'center' },
});
