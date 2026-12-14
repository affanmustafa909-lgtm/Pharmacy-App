import { BlurView } from '@react-native-community/blur';
import React from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, radii, shadows } from '@/theme';

type Props = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  intensity?: 'soft' | 'strong';
  padded?: boolean;
  blur?: boolean;
};

export function GlassCard({
  children,
  style,
  contentStyle,
  intensity = 'soft',
  padded = true,
  blur = true,
}: Props) {
  const fill =
    intensity === 'strong' ? colors.glassStrong : colors.glassSoft;

  return (
    <View style={[styles.shell, shadows.soft, style]}>
      {blur && Platform.OS === 'ios' ? (
        <BlurView blurType="light" blurAmount={18} style={StyleSheet.absoluteFill} />
      ) : null}
      <View
        style={[
          styles.fill,
          { backgroundColor: Platform.OS === 'ios' && blur ? fill : colors.glassStrong },
          padded && styles.padded,
          contentStyle,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    borderRadius: radii.xl,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.borderGlass,
  },
  fill: {
    width: '100%',
    flex: 1,
    borderRadius: radii.xl,
  },
  padded: {
    padding: 16,
  },
});


