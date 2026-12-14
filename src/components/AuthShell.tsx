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

import { GlassCard } from '@/components/glass';
import { colors, spacing, typography, shadows, gradients } from '@/theme';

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
        colors={[...gradients.authHero]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.orbTop} />
      <View style={styles.orbMid} />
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
            <View style={[styles.brandMark, shadows.soft]}>
              <LinearGradient
                colors={[...gradients.primaryCta]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Text style={styles.brandMarkText}>H</Text>
            </View>
            <Text style={styles.brand}>Hera</Text>
            <Text style={styles.brandCaption}>PHARMACY & HEALTHCARE</Text>
            <View style={styles.heading}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(90).duration(420)}>
            <GlassCard style={styles.bodyCard} intensity="strong">
              {children}
            </GlassCard>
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
  orbTop: {
    position: 'absolute',
    top: -40,
    right: -20,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(0,168,150,0.12)',
  },
  orbMid: {
    position: 'absolute',
    top: '42%',
    left: -50,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(21,158,150,0.08)',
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
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
    backgroundColor: colors.primary,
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
  bodyCard: {
    gap: spacing.lg,
  },
  footer: {
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
});
