import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, gradients, radii, shadows, typography } from '@/theme';

type Props = {
  label: string;
  onPress?: () => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  loading?: boolean;
  disabled?: boolean;
  variant?: 'gradient' | 'glass' | 'outline';
  style?: StyleProp<ViewStyle>;
};

export function GlassButton({
  label,
  onPress,
  icon,
  loading,
  disabled,
  variant = 'gradient',
  style,
}: Props) {
  const content = loading ? (
    <ActivityIndicator
      color={variant === 'gradient' ? colors.primaryContrast : colors.text}
    />
  ) : (
    <View style={styles.row}>
      {icon ? (
        <Ionicons
          name={icon}
          size={18}
          color={variant === 'gradient' ? colors.primaryContrast : colors.text}
          style={styles.icon}
        />
      ) : null}
      <Text
        style={[
          styles.label,
          variant !== 'gradient' && { color: colors.text },
        ]}
      >
        {label}
      </Text>
    </View>
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        variant === 'outline' && styles.outline,
        variant === 'glass' && styles.glass,
        variant === 'gradient' && shadows.medium,
        (disabled || loading) && styles.disabled,
        pressed && !disabled && { opacity: 0.92, transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {variant === 'gradient' ? (
        <LinearGradient
          colors={[...gradients.primaryCta]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 56,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 24,
  },
  outline: {
    backgroundColor: colors.glassStrong,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  glass: {
    backgroundColor: colors.glass,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.borderGlass,
  },
  disabled: {
    opacity: 0.55,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: {
    ...typography.button,
  },
  icon: {
    marginRight: 8,
  },
});
