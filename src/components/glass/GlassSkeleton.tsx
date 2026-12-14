import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors, radii } from '@/theme';

type Props = {
  width?: number | `${number}%`;
  height?: number;
  style?: StyleProp<ViewStyle>;
  rounded?: number;
};

export function GlassSkeleton({
  width = '100%',
  height = 16,
  style,
  rounded = radii.sm,
}: Props) {
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
  }, [opacity]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        styles.base,
        { width, height, borderRadius: rounded },
        animStyle,
        style,
      ]}
    />
  );
}

export function GlassProductSkeleton() {
  return (
    <View style={styles.product}>
      <GlassSkeleton height={200} rounded={radii.xl} />
      <GlassSkeleton width="70%" height={14} style={{ marginTop: 12 }} />
      <GlassSkeleton width="40%" height={18} style={{ marginTop: 8 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.glassTint,
  },
  product: {
    width: 180,
    marginRight: 16,
  },
});
