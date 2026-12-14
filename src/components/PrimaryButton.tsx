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

import { colors, gradients, radii, shadows, typography } from '../theme';

type Props = {
  label: string;
  onPress?: () => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  loading?: boolean;
  disabled?: boolean;
  variant?: 'solid' | 'outline';
  style?: StyleProp<ViewStyle>;
};

export function PrimaryButton({
  label,
  onPress,
  icon,
  loading,
  disabled,
  variant = 'solid',
  style,
}: Props) {
  const isOutline = variant === 'outline';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        isOutline ? styles.outline : null,
        !isOutline && shadows.medium,
        (disabled || loading) && styles.disabled,
        pressed && !disabled && { opacity: 0.92, transform: [{ scale: 0.97 }] },
        style,
      ]}
    >
      {!isOutline ? (
        <LinearGradient
          colors={[...gradients.primaryCta]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {loading ? (
        <ActivityIndicator color={isOutline ? colors.text : colors.primaryContrast} />
      ) : (
        <View style={styles.row}>
          {icon ? (
            <Ionicons
              name={icon}
              size={18}
              color={isOutline ? colors.text : colors.primaryContrast}
              style={styles.icon}
            />
          ) : null}
          <Text style={[styles.label, isOutline && styles.outlineLabel]}>{label}</Text>
        </View>
      )}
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
  outlineLabel: {
    color: colors.text,
  },
  icon: {
    marginRight: 8,
  },
});
