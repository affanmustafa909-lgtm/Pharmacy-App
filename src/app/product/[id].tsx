import { Haptics } from '@/lib/haptics';
import { router } from '@/navigation/router';
import type { RootStackParamList } from '@/navigation/types';
import { StackActions, useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {
  Dimensions,
  FlatList,
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleButton } from '@/components/CircleButton';
import { GlassCard } from '@/components/glass';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ProductVisual } from '@/components/ProductVisual';
import { QuantityStepper } from '@/components/QuantityStepper';
import { StarRating } from '@/components/StarRating';
import { useApp } from '@/context/AppContext';
import {
  checkMedicineSafety,
  loadAvailability,
  loadMedicineAlternatives,
  loadProduct,
  loadProductReviews,
  notifyBackInStock,
  resolveMediaUrl,
  toProduct,
  type MedicineAlternative,
  type MedicineSafetyBundle,
} from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { colors, radii, shadows, spacing } from '@/theme';
import type { Product, ProductRatingSummary, PublicProductReview, StoreAvailability } from '@/types';

const { width } = Dimensions.get('window');
const CARD = width * 0.72;
const GAP = 16;
const ITEM_WIDTH = CARD + GAP;

export default function ProductDetailScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'Product'>>();
  const navigation = useNavigation();
  const id = route.params?.id ?? '';
  const insets = useSafeAreaInsets();
  const {
    cartCount,
    favorites,
    toggleFavorite,
    products,
    getProduct,
    catalogStatus,
    refreshCatalog,
    rememberProducts,
    addProductToCart,
    isAuthenticated,
  } = useApp();
  const goBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.dispatch(StackActions.pop(1));
      return;
    }
    router.back();
  }, [navigation]);
  const routeProduct = getProduct(id);
  const listRef = useRef<FlatList<Product>>(null);
  const [qty, setQty] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() => {
    const idx = products.findIndex((p) => p.id === id);
    return idx >= 0 ? idx : 0;
  });
  const [remoteProduct, setRemoteProduct] = useState<Product | null>(null);
  const [productMissing, setProductMissing] = useState(false);
  const [availability, setAvailability] = useState<StoreAvailability[]>([]);
  const [showStores, setShowStores] = useState(false);
  const [notifyMsg, setNotifyMsg] = useState('');
  const [altsLoading, setAltsLoading] = useState(false);
  const [altsError, setAltsError] = useState('');
  const [exactAlts, setExactAlts] = useState<MedicineAlternative[]>([]);
  const [relatedAlts, setRelatedAlts] = useState<MedicineAlternative[]>([]);
  const [altsMessage, setAltsMessage] = useState('');
  const [altsSafety, setAltsSafety] = useState('');
  const [reviewSummary, setReviewSummary] = useState<ProductRatingSummary | null>(null);
  const [reviews, setReviews] = useState<PublicProductReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [safetyBundle, setSafetyBundle] = useState<MedicineSafetyBundle | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refreshCatalog();
    }, [refreshCatalog]),
  );

  useEffect(() => {
    const index = products.findIndex((p) => p.id === id);
    setQty(1);
    setExpanded(false);
    setProductMissing(false);
    if (index >= 0) {
      setRemoteProduct(null);
      setActiveIndex(index);
      requestAnimationFrame(() => {
        listRef.current?.scrollToOffset({ offset: index * ITEM_WIDTH, animated: false });
      });
      return;
    }
    // Missing from local catalog — fetch by id instead of falling back to products[0].
    if (!id) {
      setProductMissing(true);
      return;
    }
    let cancelled = false;
    void loadProduct(id)
      .then((fetched) => {
        if (cancelled) return;
        setRemoteProduct(fetched);
        setProductMissing(false);
      })
      .catch(() => {
        if (cancelled) return;
        setRemoteProduct(null);
        setProductMissing(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id, products]);

  const product =
    (products.find((p) => p.id === id) ??
      (products[activeIndex]?.id === id ? products[activeIndex] : undefined) ??
      routeProduct ??
      remoteProduct) ||
    undefined;

  useEffect(() => {
    if (!product?.id) {
      setReviewSummary(null);
      setReviews([]);
      return;
    }
    let cancelled = false;
    setReviewsLoading(true);
    void loadProductReviews(product.id, 1, 10)
      .then((payload) => {
        if (cancelled) return;
        setReviewSummary(payload.summary);
        setReviews(payload.items);
      })
      .catch(() => {
        if (cancelled) return;
        setReviewSummary(null);
        setReviews([]);
      })
      .finally(() => {
        if (!cancelled) setReviewsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product?.id]);

  useEffect(() => {
    if (!product?.id) {
      setExactAlts([]);
      setRelatedAlts([]);
      return;
    }
    let cancelled = false;
    setAltsLoading(true);
    setAltsError('');
    void loadMedicineAlternatives(product.id, product.storeId)
      .then((payload) => {
        if (cancelled) return;
        setExactAlts(payload.exactAlternatives ?? []);
        setRelatedAlts(payload.relatedAlternatives ?? []);
        setAltsMessage(payload.message || '');
        setAltsSafety(payload.safetyNote || '');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setExactAlts([]);
        setRelatedAlts([]);
        setAltsError(error instanceof Error ? error.message : 'Could not load alternatives');
      })
      .finally(() => {
        if (!cancelled) setAltsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product?.id, product?.storeId]);

  useEffect(() => {
    if (!isAuthenticated || !product?.id) {
      setSafetyBundle(null);
      return;
    }
    let cancelled = false;
    void checkMedicineSafety({
      productId: product.id,
      name: product.name,
      brand: product.brand,
      genericName: product.genericName,
    })
      .then((payload) => {
        if (!cancelled) setSafetyBundle(payload);
      })
      .catch(() => {
        if (!cancelled) setSafetyBundle(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, product?.id, product?.name, product?.brand, product?.genericName]);

  const description = useMemo(() => {
    if (!product) return '';
    if (expanded) return `${product.longDescription} `;
    return `${product.description} `;
  }, [expanded, product]);

  const lineTotal = product ? product.price * qty : 0;

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / ITEM_WIDTH);
    const next = Math.max(0, Math.min(products.length - 1, index));
    if (next !== activeIndex) {
      setActiveIndex(next);
      setQty(1);
      setExpanded(false);
    }
  };

  if (!product) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top, paddingHorizontal: 24 }]}>
        <CircleButton icon="chevron-back" onPress={goBack} />
        <Text style={styles.title}>
          {catalogStatus === 'loading' && !productMissing
            ? 'Loading medicine…'
            : productMissing
              ? 'This medicine was not found.'
              : 'Loading medicine…'}
        </Text>
        {productMissing ? (
          <PrimaryButton label="Go back" onPress={goBack} style={{ marginTop: 16 }} />
        ) : null}
      </View>
    );
  }

  const liked = favorites.includes(product.id);

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]} pointerEvents="box-none">
        <CircleButton icon="chevron-back" onPress={goBack} />
        <Text style={styles.brand}>Hera</Text>
        <CircleButton
          icon="bag-outline"
          badgeCount={cartCount}
          onPress={() => router.push('/(tabs)/cart')}
        />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingTop: Math.max(insets.top, 12) + 56, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
      >
        <FlatList
          ref={listRef}
          data={products}
          keyExtractor={(item) => item.id}
          horizontal
          nestedScrollEnabled
          directionalLockEnabled
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={ITEM_WIDTH}
          snapToAlignment="start"
          disableIntervalMomentum
          getItemLayout={(_, index) => ({
            length: ITEM_WIDTH,
            offset: ITEM_WIDTH * index,
            index,
          })}
          onMomentumScrollEnd={onScrollEnd}
          contentContainerStyle={styles.carousel}
          renderItem={({ item }) => (
            <View style={styles.itemWrap}>
              <GlassCard padded={false} intensity="strong" style={[styles.visualCard, { width: CARD }]}>
                <ProductVisual product={item} style={styles.visual} />
                {item.id === product.id ? (
                  <Pressable
                    onPress={() => {
                      void toggleFavorite(product.id);
                    }}
                    style={styles.heart}
                  >
                    <Ionicons
                      name={liked ? 'heart' : 'heart-outline'}
                      size={18}
                      color={liked ? '#E91E63' : colors.text}
                    />
                  </Pressable>
                ) : null}
              </GlassCard>
            </View>
          )}
        />

        <View style={styles.dots}>
          {products.map((item, index) => (
            <View key={item.id} style={[styles.dot, index === activeIndex && styles.dotActive]} />
          ))}
        </View>

        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{product.name}</Text>
            <Text style={styles.pack}>{product.packSize}</Text>
          </View>
          <Text style={styles.metaLine}>
            {[product.genericName && `Generic: ${product.genericName}`, product.strength && `Strength: ${product.strength}`]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text style={styles.metaLine}>
            {[product.brand && `Manufacturer: ${product.brand}`, product.storeName]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text style={styles.metaLine}>
            {product.inStock
              ? `In stock${product.stock != null ? ` · ${product.stock} units` : ''}`
              : 'Out of stock at this store'}
          </Text>
          {product.rxRequired ? (
            <View style={styles.rxBadge}>
              <Text style={styles.rxText}>Prescription required</Text>
            </View>
          ) : null}
          <Text style={styles.description}>
            {description}
            <Text style={styles.more} onPress={() => setExpanded((v) => !v)}>
              {expanded ? 'less' : 'more'}
            </Text>
          </Text>

          <View style={styles.priceRow}>
            <View>
              <Text style={styles.price}>{formatMoney(lineTotal)}</Text>
              {qty > 1 ? (
                <Text style={styles.unitPrice}>{formatMoney(product.price)} each</Text>
              ) : null}
            </View>
            <QuantityStepper value={qty} onChange={setQty} />
          </View>

          <View style={styles.actionRow}>
            {product.rxRequired ? (
              <Pressable style={styles.secondaryBtn} onPress={() => router.push('/scan')}>
                <Text style={styles.secondaryText}>Upload Rx</Text>
              </Pressable>
            ) : null}
            {!product.inStock ? (
              <>
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => {
                    void loadAvailability(product.id).then((payload) => {
                      setAvailability(payload.stores);
                      setShowStores(true);
                    });
                  }}
                >
                  <Text style={styles.secondaryText}>Check nearby stores</Text>
                </Pressable>
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => {
                    void notifyBackInStock(product.id)
                      .then(() => setNotifyMsg('We will notify you when this is back in stock.'))
                      .catch((error: unknown) =>
                        setNotifyMsg(error instanceof Error ? error.message : 'Could not set alert'),
                      );
                  }}
                >
                  <Text style={styles.secondaryText}>Notify me</Text>
                </Pressable>
              </>
            ) : null}
          </View>
          {notifyMsg ? <Text style={styles.notifyMsg}>{notifyMsg}</Text> : null}
          {showStores ? (
            <GlassCard intensity="strong" style={styles.storeList}>
              <Text style={styles.storeTitle}>Nearby store availability</Text>
              {availability.length === 0 ? (
                <Text style={styles.unitPrice}>No other stores found for this medicine.</Text>
              ) : (
                availability.map((store) => (
                  <Pressable
                    key={store.productId}
                    style={styles.storeRow}
                    onPress={() => {
                      // Browse the other store's product without remapping the cart.
                      setShowStores(false);
                      router.push(`/product/${store.productId}`);
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.storeName}>{store.storeName}</Text>
                      <Text style={styles.unitPrice}>
                        {store.inStock ? `${store.stock} in stock` : 'Out of stock'} · Open until {store.openUntil}
                      </Text>
                    </View>
                    <Text style={styles.storePrice}>{formatMoney(store.price)}</Text>
                  </Pressable>
                ))
              )}
            </GlassCard>
          ) : null}

          {safetyBundle ? (
            <GlassCard intensity="soft" style={styles.altBlock}>
              <Text style={styles.storeTitle}>Safety summary</Text>
              <Text style={styles.unitPrice}>{safetyBundle.allergy.message}</Text>
              <Text style={[styles.unitPrice, { marginTop: 6 }]}>
                {safetyBundle.interactions.message}
              </Text>
              {safetyBundle.monograph?.message ? (
                <Text style={[styles.unitPrice, { marginTop: 6 }]}>
                  {safetyBundle.monograph.message}
                </Text>
              ) : null}
              <Text style={[styles.unitPrice, { marginTop: 8 }]}>{safetyBundle.disclaimer}</Text>
              <Pressable style={styles.secondaryBtn} onPress={() => router.push('/medicine-safety')}>
                <Text style={styles.secondaryText}>Manage allergies & medications</Text>
              </Pressable>
              {(safetyBundle.allergy.escalateToPharmacist ||
                safetyBundle.interactions.escalateToPharmacist) && (
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => router.push('/pharmacist-chat')}
                >
                  <Text style={styles.secondaryText}>Ask pharmacist</Text>
                </Pressable>
              )}
            </GlassCard>
          ) : null}

          <GlassCard intensity="soft" style={styles.altBlock}>
            <Text style={styles.storeTitle}>Customer reviews</Text>
            {reviewsLoading ? (
              <Text style={styles.unitPrice}>Loading reviews…</Text>
            ) : reviewSummary && reviewSummary.totalReviews > 0 ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                  <Text style={{ fontSize: 28, fontWeight: '800', color: colors.text }}>
                    {reviewSummary.averageRating.toFixed(1)}
                  </Text>
                  <View style={{ gap: 2 }}>
                    <StarRating value={Math.round(reviewSummary.averageRating)} size={16} />
                    <Text style={styles.unitPrice}>
                      {reviewSummary.totalReviews} verified review{reviewSummary.totalReviews === 1 ? '' : 's'}
                    </Text>
                  </View>
                </View>
                {([5, 4, 3, 2, 1] as const).map((star) => {
                  const count = reviewSummary.distribution[star] ?? 0;
                  const pct = reviewSummary.totalReviews > 0 ? Math.round((count / reviewSummary.totalReviews) * 100) : 0;
                  return (
                    <View key={star} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                      <Text style={{ width: 26, fontSize: 12, color: colors.textSecondary }}>{star}★</Text>
                      <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' }}>
                        <View style={{ width: `${pct}%`, height: '100%', backgroundColor: '#F59E0B' }} />
                      </View>
                      <Text style={{ width: 24, fontSize: 11, color: colors.textMuted, textAlign: 'right' }}>{count}</Text>
                    </View>
                  );
                })}
                {reviews.map((rev) => (
                  <View key={rev.id} style={{ paddingTop: 10, marginTop: 8, borderTopWidth: 1, borderTopColor: colors.border, gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.storeName}>{rev.customerName}</Text>
                      <Text style={styles.unitPrice}>{new Date(rev.createdAt).toLocaleDateString()}</Text>
                    </View>
                    <StarRating value={rev.rating} size={14} />
                    <Text style={{ fontSize: 13, color: colors.text, lineHeight: 18 }}>{rev.comment}</Text>
                    {rev.photos.length > 0 ? (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 4 }}>
                        {rev.photos.map((p, i) => {
                          const uri = resolveMediaUrl(p) || p;
                          return (
                            <Image
                              key={`${rev.id}-img-${i}`}
                              source={{ uri }}
                              style={{ width: 58, height: 58, borderRadius: 8, backgroundColor: colors.backgroundAlt }}
                            />
                          );
                        })}
                      </ScrollView>
                    ) : null}
                  </View>
                ))}
              </>
            ) : (
              <Text style={styles.unitPrice}>No verified reviews yet for this product.</Text>
            )}
          </GlassCard>

          <GlassCard intensity="soft" style={styles.altBlock}>
            <Text style={styles.storeTitle}>Same formula / Alternatives</Text>
            <Text style={styles.unitPrice}>
              {altsSafety ||
                'Formula matches are not a clinical interchangeability claim. Ask a pharmacist before substituting.'}
            </Text>
            {altsLoading ? <Text style={styles.unitPrice}>Loading alternatives…</Text> : null}
            {altsError ? <Text style={styles.notifyMsg}>{altsError}</Text> : null}
            {!altsLoading && !altsError && exactAlts.length === 0 && relatedAlts.length === 0 ? (
              <Text style={styles.unitPrice}>{altsMessage || 'No same-formula alternatives found.'}</Text>
            ) : null}
            {[...exactAlts, ...relatedAlts].map((item, index) => {
              const mapped = toProduct(item, index);
              return (
                <Pressable
                  key={item.id}
                  style={styles.storeRow}
                  onPress={() => router.push(`/product/${item.id}`)}
                >
                  <ProductVisual product={mapped} compact style={styles.altThumb} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.storeName}>{item.name}</Text>
                    <Text style={styles.unitPrice}>
                      {[item.brand, item.strength, item.unitLabel, item.matchLabel].filter(Boolean).join(' · ')}
                    </Text>
                    <Text style={styles.unitPrice}>
                      {item.inStock ? 'In stock' : 'Out of stock'} · {formatMoney(item.price)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </GlassCard>
        </View>
      </ScrollView>

      <GlassCard
        intensity="strong"
        style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}
      >
        <PrimaryButton
          label={
            product.rxRequired && product.inStock
              ? `Add ${qty} · Rx required`
              : product.inStock
                ? `Add ${qty} · ${formatMoney(lineTotal)}`
                : 'Unavailable'
          }
          icon="bag-outline"
          onPress={() => {
            if (!product.inStock) return;
            try {
              rememberProducts([product]);
              addProductToCart(product, qty);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.toCart();
            } catch {
              router.toCart();
            }
          }}
        />
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 100,
    elevation: 100,
  },
  brand: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  carousel: {
    paddingHorizontal: (width - CARD) / 2,
  },
  itemWrap: {
    width: ITEM_WIDTH,
  },
  visualCard: {
    overflow: 'hidden',
  },
  visual: {
    minHeight: 340,
    height: 340,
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
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.md,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.glassTint,
  },
  dotActive: {
    backgroundColor: colors.text,
    width: 16,
  },
  body: {
    paddingHorizontal: spacing.xl,
    marginTop: spacing.xl,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  title: {
    flex: 1,
    fontSize: 28,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.4,
  },
  pack: {
    fontSize: 16,
    color: colors.textSecondary,
    marginLeft: 12,
  },
  metaLine: {
    marginTop: 6,
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  rxBadge: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    backgroundColor: colors.chipOrange,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  rxText: {
    color: colors.chipOrangeText,
    fontWeight: '700',
    fontSize: 12,
  },
  actionRow: {
    marginTop: spacing.lg,
    gap: 8,
  },
  secondaryBtn: {
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  secondaryText: {
    color: colors.accentDark,
    fontWeight: '700',
    textAlign: 'center',
  },
  notifyMsg: {
    marginTop: 8,
    color: colors.textSecondary,
    fontSize: 13,
  },
  altBlock: {
    marginTop: spacing.xl,
    gap: 8,
  },
  altThumb: {
    width: 52,
    minHeight: 52,
  },
  storeList: {
    marginTop: spacing.lg,
    gap: 10,
  },
  storeTitle: {
    fontWeight: '700',
    color: colors.text,
  },
  storeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  storeName: {
    fontWeight: '700',
    color: colors.text,
  },
  storePrice: {
    fontWeight: '700',
    color: colors.text,
  },
  description: {
    marginTop: spacing.md,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textSecondary,
  },
  more: {
    fontWeight: '700',
    color: colors.text,
  },
  priceRow: {
    marginTop: spacing.xxl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  price: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.text,
  },
  unitPrice: {
    marginTop: 4,
    fontSize: 13,
    color: colors.textSecondary,
  },
  footer: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: 0,
    paddingTop: spacing.md,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
});
