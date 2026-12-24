import { router } from '@/navigation/router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AuthShell } from '@/components/AuthShell';
import { AuthTextField } from '@/components/AuthTextField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useApp } from '@/context/AppContext';
import { CUSTOMER_PASSWORD_MIN_LENGTH, validateCustomerPassword } from '@/lib/passwordValidation';
import { colors, spacing } from '@/theme';

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function SignUpScreen() {
  const { signUp } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = () => {
    const nextNameError = !name.trim() ? 'Full name is required' : '';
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
    setNameError(nextNameError);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    setFormError('');
    if (nextNameError || nextEmailError || nextPasswordError || loading) return;

    setLoading(true);
    void signUp({
      name: name.trim(),
      email: email.trim(),
      password,
      phone: phone.trim() || undefined,
    })
      .then((result) => {
        if (result.status === 'verify') {
          router.push(
            `/verify-email?email=${encodeURIComponent(result.email)}`,
          );
        } else {
          router.replace('/');
        }
      })
      .catch((error: unknown) => {
        setFormError(error instanceof Error ? error.message : 'Could not create account');
      })
      .finally(() => setLoading(false));
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Join Hera for faster reorders, delivery tracking, and pharmacy reminders."
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Already have an account?</Text>
          <Pressable onPress={() => router.replace('/sign-in')} disabled={loading}>
            <Text style={styles.footerLink}>Sign in</Text>
          </Pressable>
        </View>
      }
    >
      <AuthTextField
        label="Full name"
        value={name}
        onChangeText={(value) => {
          setName(value);
          if (nameError) setNameError('');
        }}
        error={nameError}
        autoCapitalize="words"
        textContentType="name"
        autoComplete="name"
        placeholder="Your name"
        returnKeyType="next"
      />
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
        textContentType="newPassword"
        autoComplete="password-new"
        placeholder="At least 6 characters"
        returnKeyType="next"
      />
      <AuthTextField
        label="Phone (optional)"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        placeholder="Contact number"
        returnKeyType="done"
        onSubmitEditing={onSubmit}
      />
      {formError ? <Text style={styles.formError}>{formError}</Text> : null}
      <PrimaryButton
        label={loading ? 'Creating account…' : 'Create account'}
        loading={loading}
        onPress={onSubmit}
      />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  formError: {
    color: colors.danger,
    fontWeight: '600',
    fontSize: 13,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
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
