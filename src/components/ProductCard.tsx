import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { Haptics } from '@/lib/haptics';
import { router } from '@/navigation/router';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated';

import { useApp } from '../context/AppContext';
import { formatMoney } from '../lib/format';
import { colors, gradients, radii, shadows } from '../theme';
import type { Product } from '../types';

const TONE_MAP: Record<Product['cardTone'], string> = {
  blue: '#D4F0F7',
  pink: '#F9C5D5',
  mint: '#D8F3E8',
  lavender: '#E8E4F8',
};

type Props = {
  product: Product;
  width?: number;
};

export function ProductCard({ product, width = 270 }: Props) {
  const { favorites, cart, addProductToCart, toggleFavorite } = useApp();
  const liked = favorites.includes(product.id);
  const inCart = cart.some((item) => item.productId === product.id);
  const addScale = useSharedValue(1);
  const addStyle = useAnimatedStyle(() => ({
    transform: [{ scale: addScale.value }],
  }));
  const [useFallback, setUseFallback] = React.useState(false);
  const [imageFailed, setImageFailed] = React.useState(false);
  React.useEffect(() => {
    setUseFallback(false);
    setImageFailed(false);
  }, [product.id, product.image, product.imageFallback]);

  const imageSource =
    useFallback && product.imageFallback
      ? product.imageFallback
      : !imageFailed
        ? product.image
        : undefined;

  return (
    <Pressable
      onPress={() => router.push(`/product/${product.id}`)}
      style={[
        styles.card,
        shadows.soft,
        { width, backgroundColor: TONE_MAP[product.cardTone] },
      ]}
    >
      {imageSource ? (
        <Image
          source={imageSource}
          style={styles.image}
          resizeMode="cover"
          onError={() => {
            if (!useFallback && product.imageFallback) {
              setUseFallback(true);
              return;
            }
            setImageFailed(true);
          }}
        />
      ) : null}

      <LinearGradient
        colors={[...gradients.productFade]}
        locations={[0.4, 0.7, 1]}
        style={styles.fade}
      />

      <View style={styles.glassPlate} />

      <Pressable
        onPress={() => {
          void toggleFavorite(product.id).catch(() => {
            // Keep the optimistic heart flip reversible via AppContext; ignore UI noise.
          });
        }}
        style={[styles.heart, shadows.soft]}
        hitSlop={8}
      >
        <Ionicons
          name={liked ? 'heart' : 'heart-outline'}
          size={18}
          color={liked ? '#E91E63' : colors.text}
        />
      </Pressable>

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {product.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={styles.price}>{formatMoney(product.price)}</Text>
          {product.reviewCount && product.reviewCount > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Ionicons name="star" size={12} color="#F59E0B" />
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>
                {(product.rating ?? 0).toFixed(1)} ({product.reviewCount})
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <Pressable
        onPress={() => {
          addProductToCart(product);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          addScale.value = withSequence(
            withSpring(0.85, { damping: 12 }),
            withSpring(1, { damping: 10 }),
          );
        }}
        hitSlop={8}
        style={styles.addHit}
      >
        <Animated.View
          style={[styles.add, inCart && styles.added, shadows.soft, addStyle]}
        >
          <LinearGradient
            colors={[...gradients.primaryCta]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons
            name={inCart ? 'checkmark' : 'add'}
            size={18}
            color={colors.primaryContrast}
          />
        </Animated.View>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 340,
    borderRadius: radii.xl,
    marginRight: 16,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.borderGlass,
  },
  image: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  fade: {
    ...StyleSheet.absoluteFill,
  },
  glassPlate: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    height: 78,
    borderRadius: radii.lg,
    backgroundColor: colors.glassSoft,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.borderGlass,
  },
  heart: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.glassStrong,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.borderGlass,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  info: {
    position: 'absolute',
    left: 22,
    right: 70,
    bottom: 24,
    zIndex: 2,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  price: {
    marginTop: 4,
    fontSize: 24,
    fontWeight: '700',
    color: colors.text,
  },
  addHit: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    zIndex: 3,
  },
  add: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  added: {
    backgroundColor: colors.accentDark,
  },
});
