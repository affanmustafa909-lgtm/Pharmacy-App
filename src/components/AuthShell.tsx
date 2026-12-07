import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing, typography, radii, shadows } from '@/theme';

type Props = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
};

export function AuthShell({ title, subtitle, children, footer }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={['#E2F5F0', '#F8FCFB', '#FFFFFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: Math.max(insets.top, 16) + 18,
              paddingBottom: Math.max(insets.bottom, 16) + 24,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={FadeInDown.duration(420)} style={styles.brandBlock}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>H</Text>
            </View>
            <Text style={styles.brand}>Hera</Text>
            <Text style={styles.brandCaption}>PHARMACY & HEALTHCARE</Text>
            <View style={styles.heading}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(90).duration(420)} style={styles.body}>
            {children}
          </Animated.View>

          {footer ? (
            <Animated.View entering={FadeInDown.delay(160).duration(420)} style={styles.footer}>
              {footer}
            </Animated.View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
    gap: spacing.xl,
  },
  brandBlock: {
    alignItems: 'flex-start',
    gap: 5,
  },
  brandMark: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
    ...shadows.soft,
  },
  brandMarkText: {
    color: '#FFFFFF',
    fontSize: 27,
    fontWeight: '800',
  },
  brand: {
    ...typography.hero,
    fontSize: 34,
    lineHeight: 40,
    color: colors.accentDark,
  },
  brandCaption: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    color: colors.accent,
  },
  heading: {
    gap: 8,
    marginTop: 18,
  },
  title: {
    ...typography.title,
    fontSize: 26,
    color: colors.text,
  },
  subtitle: {
    ...typography.body,
    maxWidth: 320,
    color: colors.textSecondary,
  },
  body: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xl,
    gap: spacing.lg,
    borderWidth: 1,
    borderColor: '#E5F1ED',
    ...shadows.soft,
  },
  footer: {
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
});