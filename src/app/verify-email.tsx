import { useRoute, type RouteProp } from '@react-navigation/native';
import { router } from '@/navigation/router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AuthStackParamList } from '@/navigation/types';

import { AuthShell } from '@/components/AuthShell';
import { AuthTextField } from '@/components/AuthTextField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useApp } from '@/context/AppContext';
import { resendVerificationEmail, verifyCustomerEmail } from '@/lib/api';
import { colors, spacing } from '@/theme';

export default function VerifyEmailScreen() {
  const route = useRoute<RouteProp<AuthStackParamList, 'VerifyEmail'>>();
  const { completeEmailVerification } = useApp();
  const email = (route.params?.email ?? '').trim();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [formError, setFormError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [expiresAt, setExpiresAt] = useState(() => Date.now() + 15 * 60 * 1000);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);

  useEffect(() => {
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  const onVerify = () => {
    const nextCodeError = !code.trim() ? 'Enter the 6-digit code from your email.' : '';
    setCodeError(nextCodeError);
    setFormError('');
    if (!email) {
      setFormError('Email is missing. Go back and sign up again.');
      return;
    }
    if (nextCodeError || loading) return;

    setLoading(true);
    void verifyCustomerEmail({ email, code: code.trim() })
      .then(async (session) => {
        await completeEmailVerification(session);
        if (route?.params?.returnTo === 'Checkout') {
          router.replace('/checkout');
        } else {
          router.replace('/');
        }
      })
      .catch((error: unknown) => {
        setFormError(error instanceof Error ? error.message : 'Verification failed');
      })
      .finally(() => setLoading(false));
  };

  const onResend = () => {
    if (!email || loading) return;
    setLoading(true);
    setFormError('');
    void resendVerificationEmail(email)
      .then((result) => {
        setInfo(result.message || 'A new code was sent.');
        setExpiresAt(Date.now() + (result.expiresInMinutes ?? 15) * 60 * 1000);
      })
      .catch((error: unknown) => {
        setFormError(error instanceof Error ? error.message : 'Could not resend code');
      })
      .finally(() => setLoading(false));
  };

  return (
    <AuthShell
      title="Verify your email"
      subtitle={`We sent a 6-digit code to ${email || 'your email'}. Enter it below to finish registration.`}
      footer={
        <Pressable onPress={() => router.replace('/sign-in')} disabled={loading}>
          <Text style={styles.footerLink}>Back to sign in</Text>
        </Pressable>
      }
    >
      <AuthTextField
        label="Verification code"
        value={code}
        onChangeText={(value) => {
          setCode(value);
          if (codeError) setCodeError('');
        }}
        error={codeError}
        keyboardType="number-pad"
        placeholder="6-digit code"
        autoComplete="one-time-code"
      />
      {secondsLeft > 0 ? (
        <Text style={styles.meta}>Code expires in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}</Text>
      ) : (
        <Text style={styles.metaWarn}>Code may have expired. Request a new one.</Text>
      )}
      {formError ? <Text style={styles.formError}>{formError}</Text> : null}
      {info ? <Text style={styles.info}>{info}</Text> : null}
      <View style={{ marginTop: spacing.md }}>
        <PrimaryButton label="Verify and continue" loading={loading} onPress={onVerify} />
      </View>
      <Pressable style={styles.resend} onPress={onResend} disabled={loading}>
        <Text style={styles.footerLink}>Resend code</Text>
      </Pressable>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  meta: { color: colors.textSecondary, fontSize: 13, marginTop: 4 },
  metaWarn: { color: colors.warning, fontSize: 13, marginTop: 4 },
  formError: { color: colors.danger, marginTop: spacing.sm },
  info: { color: colors.accent, marginTop: spacing.sm },
  footerLink: { color: colors.accent, fontWeight: '600', textAlign: 'center' },
  resend: { marginTop: spacing.lg, alignItems: 'center' },
});