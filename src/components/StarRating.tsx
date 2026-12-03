import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';

import { colors, spacing } from '@/theme';

type Props = {
  value: number;
  onChange?: (rating: number) => void;
  size?: number;
  interactive?: boolean;
};

export function StarRating({ value, onChange, size = 28, interactive = false }: Props) {
  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        const icon = (
          <Ionicons
            name={filled ? 'star' : 'star-outline'}
            size={size}
            color={filled ? colors.warning : colors.textMuted}
          />
        );
        if (!interactive || !onChange) {
          return (
            <View key={star} style={styles.star}>
              {icon}
            </View>
          );
        }
        return (
          <Pressable
            key={star}
            onPress={() => onChange(star)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`${star} star${star === 1 ? '' : 's'}`}
            style={styles.star}
          >
            {icon}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  star: { paddingVertical: 2 },
});
