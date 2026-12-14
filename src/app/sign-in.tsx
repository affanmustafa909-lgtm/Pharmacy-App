import { router } from '@/navigation/router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AuthShell } from '@/components/AuthShell';
import { AuthTextField } from '@/components/AuthTextField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useApp } from '@/context/AppContext';
import { colors, spacing } from '@/theme';

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function SignInScreen() {
  const { signIn } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = () => {
    const nextEmailError = !email.trim()
      ? 'Email is required'
      : !isValidEmail(email)
        ? 'Enter a valid email address'
        : '';
    const nextPasswordError = !password
      ? 'Password is required'
      : password.length < 6
        ? 'Password must be at least 6 characters'
        : '';
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    setFormError('');
    if (nextEmailError || nextPasswordError || loading) return;

    setLoading(true);
    void signIn({ email: email.trim(), password })
      .catch((error: unknown) => {
        setFormError(error instanceof Error ? error.message : 'Could not sign in');
      })
      .finally(() => setLoading(false));
  };

  return (
    <AuthShell
      title="Welcome to Hera"
      subtitle="Sign in to reorder medicines, track deliveries, and manage prescriptions."
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>New to Hera?</Text>
          <Pressable onPress={() => router.push('/sign-up')} disabled={loading}>
            <Text style={styles.footerLink}>Create account</Text>
          </Pressable>
        </View>
      }
    >
      <AuthTextField
        label="Email"
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          if (emailError) setEmailError('');
        }}
        error={emailError}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        placeholder="you@email.com"
        returnKeyType="next"
      />
      <AuthTextField
        label="Password"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          if (passwordError) setPasswordError('');
        }}
        error={passwordError}
        secureToggle
        textContentType="password"
        autoComplete="password"
        placeholder="Your password"
        returnKeyType="done"
        onSubmitEditing={onSubmit}
      />
      <Pressable
        onPress={() =>
          router.push(
            email.trim()
              ? `/forgot-password?email=${encodeURIComponent(email.trim())}`
              : '/forgot-password',
          )
        }
        disabled={loading}
        style={styles.forgotWrap}
      >
        <Text style={styles.forgotLink}>Forgot password?</Text>
      </Pressable>
      {formError ? <Text style={styles.formError}>{formError}</Text> : null}
      <PrimaryButton label={loading ? 'Signing in…' : 'Sign in'} loading={loading} onPress={onSubmit} />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  formError: {
    color: colors.danger,
    fontWeight: '600',
    fontSize: 13,
  },
  forgotWrap: {
    alignSelf: 'flex-end',
    marginTop: -4,
  },
  forgotLink: {
    color: colors.accentDark,
    fontWeight: '600',
    fontSize: 13,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  footerText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  footerLink: {
    color: colors.accentDark,
    fontWeight: '700',
    fontSize: 14,
  },
});
