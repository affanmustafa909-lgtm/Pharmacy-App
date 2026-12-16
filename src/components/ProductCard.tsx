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
  blue: '#EAF6FA',
  pink: '#FCEEF2',
  mint: '#E8F7F0',
  lavender: '#F1EFFA',
};

type Props = {
  product: Product;
  width?: number;
};

export function ProductCard({ product, width = 270 }: Props) {
  const { favorites, cart, addToCart, toggleFavorite } = useApp();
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
      style={({ pressed }) => [
        styles.card,
        shadows.soft,
        { width, transform: [{ scale: pressed ? 0.985 : 1 }] },
      ]}
    >
      <View style={[styles.imageArea, { backgroundColor: TONE_MAP[product.cardTone] }]}>
        {imageSource ? (
          <Image
            source={imageSource}
            style={styles.image}
            resizeMode="contain"
            onError={() => {
              if (!useFallback && product.imageFallback) {
                setUseFallback(true);
                return;
              }
              setImageFailed(true);
            }}
          />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Ionicons name="medkit-outline" size={48} color={colors.primary} />
            <Text style={styles.placeholderText}>Medicine image</Text>
          </View>
        )}

        <View style={styles.imageLabel}>
          <Ionicons name="shield-checkmark" size={11} color={colors.accentDark} />
          <Text style={styles.imageLabelText}>HEALTH ESSENTIAL</Text>
        </View>

        <Pressable
          onPress={() => {
            void toggleFavorite(product.id).catch(() => {
              // Keep the optimistic heart flip reversible via AppContext.
            });
          }}
          style={[styles.heart, shadows.soft]}
          hitSlop={8}
        >
          <Ionicons
            name={liked ? 'heart' : 'heart-outline'}
            size={19}
            color={liked ? '#E91E63' : colors.text}
          />
        </Pressable>
      </View>

      <View style={styles.info}>
        <View style={styles.details}>
          <Text style={styles.name} numberOfLines={2}>
            {product.name}
          </Text>
          <Text style={styles.price}>{formatMoney(product.price)}</Text>
          <Text style={styles.priceCaption}>Price</Text>
        </View>

        <Pressable
          onPress={() => {
            addToCart(product.id);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            addScale.value = withSequence(
              withSpring(0.88, { damping: 12 }),
              withSpring(1, { damping: 10 }),
            );
          }}
          hitSlop={8}
          style={styles.addHit}
        >
          <Animated.View
            style={[styles.add, inCart && styles.added, addStyle]}
          >
            <LinearGradient
              colors={[...gradients.primaryCta]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons
              name={inCart ? 'checkmark' : 'add'}
              size={21}
              color={colors.primaryContrast}
            />
          </Animated.View>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 350,
    borderRadius: 26,
    marginRight: 16,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0EFEB',
    elevation: 5,
    shadowColor: '#164E46',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.10,
    shadowRadius: 16,
  },
  imageArea: {
    height: 220,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  placeholderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#718A84',
  },
  imageLabel: {
    position: 'absolute',
    left: 13,
    bottom: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.96)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2EFEB',
  },
  imageLabelText: {
    color: '#087F75',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  heart: {
    position: 'absolute',
    top: 13,
    right: 13,
    width: 41,
    height: 41,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E3EFEC',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    elevation: 3,
  },
  info: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F0F5F3',
  },
  details: {
    flex: 1,
    paddingRight: 9,
    justifyContent: 'center',
  },
  name: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '800',
    color: '#173F3A',
    minHeight: 42,
  },
  price: {
    marginTop: 7,
    fontSize: 23,
    fontWeight: '900',
    color: '#087F75',
    letterSpacing: -0.4,
  },
  priceCaption: {
    marginTop: 2,
    fontSize: 10,
    color: '#8AA19B',
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  addHit: {
    alignSelf: 'center',
  },
  add: {
    width: 47,
    height: 47,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#078F83',
    elevation: 4,
    shadowColor: '#087F75',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 7,
  },
  added: {
    backgroundColor: '#087F75',
  },
});
