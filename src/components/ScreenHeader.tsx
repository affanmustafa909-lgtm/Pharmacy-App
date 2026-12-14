import { router } from '@/navigation/router';
import { StackActions, useNavigation } from '@react-navigation/native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radii, spacing, typography } from '../theme';
import { CircleButton } from './CircleButton';

type Props = {
  title: string;
  rightLabel?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  showBack?: boolean;
};

export function ScreenHeader({
  title,
  rightLabel,
  onBack,
  right,
  showBack = true,
}: Props) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (navigation.canGoBack()) {
      navigation.dispatch(StackActions.pop(1));
      return;
    }
    router.back();
  };

  return (
    <View style={[styles.wrap, { paddingTop: Math.max(insets.top, 12) }]}>
      <View style={styles.row}>
        {showBack ? (
          <View style={styles.side}>
            <CircleButton icon="chevron-back" onPress={handleBack} />
          </View>
        ) : (
          <View style={styles.spacer} />
        )}
        <View style={styles.titlePill} pointerEvents="none">
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <View style={styles.side}>
          {right ? (
            right
          ) : rightLabel ? (
            <Text style={styles.rightLabel}>{rightLabel}</Text>
          ) : (
            <View style={styles.spacer} />
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
    zIndex: 20,
    elevation: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    gap: 10,
  },
  side: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 21,
  },
  titlePill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.glassStrong,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.borderGlass,
  },
  title: {
    ...typography.brand,
    fontSize: 17,
  },
  rightLabel: {
    ...typography.caption,
    width: 64,
    textAlign: 'right',
  },
  spacer: {
    width: 44,
  },
});
