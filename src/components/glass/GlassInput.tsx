import Ionicons from 'react-native-vector-icons/Ionicons';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import { colors, radii, spacing } from '@/theme';

type Props = TextInputProps & {
  label?: string;
  error?: string;
  secureToggle?: boolean;
  leftIcon?: React.ComponentProps<typeof Ionicons>['name'];
};

export function GlassInput({
  label,
  error,
  secureToggle,
  secureTextEntry,
  leftIcon,
  style,
  ...rest
}: Props) {
  const [hidden, setHidden] = useState(Boolean(secureTextEntry || secureToggle));
  const isSecure = secureToggle ? hidden : secureTextEntry;

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.field, error ? styles.fieldError : null]}>
        {leftIcon ? (
          <Ionicons name={leftIcon} size={18} color={colors.textSecondary} />
        ) : null}
        <TextInput
          {...rest}
          secureTextEntry={isSecure}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, style]}
        />
        {secureToggle ? (
          <Pressable
            onPress={() => setHidden((prev) => !prev)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
          >
            <Ionicons
              name={hidden ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={colors.textSecondary}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  field: {
    minHeight: 54,
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.borderGlass,
    backgroundColor: colors.glassStrong,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fieldError: {
    borderColor: colors.danger,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
    paddingVertical: 14,
  },
  error: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.danger,
  },
});
