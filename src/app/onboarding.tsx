import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import React, { useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassButton, GlassCard } from '@/components/glass';
import { markOnboardingSeen } from '@/lib/onboarding';
import { colors, gradients, radii, spacing, typography } from '@/theme';

const { width } = Dimensions.get('window');

type Slide = {
  id: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
};

const SLIDES: Slide[] = [
  {
    id: '1',
    icon: 'medkit-outline',
    title: 'Your pharmacy, delivered',
    body: 'Browse trusted medicines from nearby Hera pharmacies and get them delivered to your door.',
  },
  {
    id: '2',
    icon: 'camera-outline',
    title: 'Scan or upload prescriptions',
    body: 'Snap packaging or upload a prescription. Hera helps match medicines and send them for pharmacist review.',
  },
  {
    id: '3',
    icon: 'navigate-outline',
    title: 'Track every order live',
    body: 'Follow preparation, rider assignment, and live delivery updates until your medicines arrive safely.',
  },
];

type Props = {
  onDone: () => void;
};

export default function OnboardingScreen({ onDone }: Props) {
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);

  const finish = async () => {
    await markOnboardingSeen();
    onDone();
  };

  const next = () => {
    if (index >= SLIDES.length - 1) {
      void finish();
      return;
    }
    const nextIndex = index + 1;
    listRef.current?.scrollToIndex({ index: nextIndex, animated: true });
    setIndex(nextIndex);
  };

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const nextIndex = Math.round(event.nativeEvent.contentOffset.x / width);
    setIndex(Math.max(0, Math.min(SLIDES.length - 1, nextIndex)));
  };

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={[...gradients.authHero]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.orbA} />
      <View style={styles.orbB} />

      <View style={[styles.top, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
        <Text style={styles.brand}>Hera</Text>
        <Text style={styles.caption}>PHARMACY & HEALTHCARE</Text>
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            <Animated.View entering={FadeInDown.duration(420)}>
              <GlassCard intensity="strong" style={styles.card}>
                <View style={styles.iconWrap}>
                  <LinearGradient
                    colors={[...gradients.primaryCta]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <Ionicons name={item.icon} size={34} color="#fff" />
                </View>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.body}>{item.body}</Text>
              </GlassCard>
            </Animated.View>
          </View>
        )}
      />

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <View style={styles.dots}>
          {SLIDES.map((slide, i) => (
            <View key={slide.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        <GlassButton
          label={index === SLIDES.length - 1 ? 'Get started' : 'Continue'}
          onPress={next}
        />
        {index < SLIDES.length - 1 ? (
          <GlassButton label="Skip" variant="glass" onPress={() => void finish()} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  orbA: {
    position: 'absolute',
    top: -40,
    right: -30,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(0,168,150,0.12)',
  },
  orbB: {
    position: 'absolute',
    bottom: 120,
    left: -50,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(21,158,150,0.08)',
  },
  top: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.lg,
  },
  brand: {
    ...typography.hero,
    color: colors.accentDark,
  },
  caption: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    color: colors.accent,
  },
  slide: {
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
  },
  card: {
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 320,
    justifyContent: 'center',
  },
  iconWrap: {
    width: 76,
    height: 76,
    borderRadius: 28,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  title: {
    ...typography.title,
    textAlign: 'center',
    fontSize: 26,
  },
  body: {
    ...typography.body,
    textAlign: 'center',
    maxWidth: 300,
  },
  footer: {
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.glassTint,
  },
  dotActive: {
    width: 22,
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
  },
});
