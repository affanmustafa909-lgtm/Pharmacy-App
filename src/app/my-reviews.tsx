import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StarRating } from '@/components/StarRating';
import { getCustomerToken, loadMyProductReviews, loadMyReviews, resolveMediaUrl } from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';
import type { ProductReview, StoreReview } from '@/types';

type TabMode = 'product' | 'store';

function statusBadgeStyle(status: ProductReview['status']) {
  if (status === 'approved') {
    return { bg: colors.chipTeal, text: colors.chipTealText, label: 'Approved', icon: 'checkmark-circle-outline' as const };
  }
  if (status === 'rejected') {
    return { bg: '#FEE2E2', text: '#B91C1C', label: 'Rejected', icon: 'close-circle-outline' as const };
  }
  return { bg: colors.chipOrange, text: colors.chipOrangeText, label: 'Pending', icon: 'time-outline' as const };
}

export default function MyReviewsScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabMode>('product');
  const [productReviews, setProductReviews] = useState<ProductReview[]>([]);
  const [storeReviews, setStoreReviews] = useState<StoreReview[]>([]);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [authToken, setAuthToken] = useState<string | null>(null);

  const loadAll = useCallback(async (nextPage = 1, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');
    try {
      const [prodPayload, storeList] = await Promise.all([
        loadMyProductReviews(nextPage, 20),
        nextPage === 1 ? loadMyReviews() : Promise.resolve(null),
      ]);
      setAuthToken(getCustomerToken());
      setTotal(prodPayload.total);
      setPage(prodPayload.page);
      setProductReviews((prev) => (append ? [...prev, ...prodPayload.items] : prodPayload.items));
      if (storeList) setStoreReviews(storeList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load reviews.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAll(1, false);
    }, [loadAll]),
  );

  const openEdit = (rev: ProductReview) => {
    if (!rev.orderItemId) return;
    const params = new URLSearchParams({
      orderNumber: rev.orderNumber || '',
      productName: rev.productName || 'Product',
      reviewId: rev.id,
      initialRating: String(rev.rating),
      initialComment: rev.comment,
    });
    if (rev.productId) params.set('productId', rev.productId);
    if (rev.productImageUrl) params.set('productImageUrl', rev.productImageUrl);
    if (rev.photos?.length) params.set('initialPhotos', JSON.stringify(rev.photos));
    router.push(`/reviews/write-product/${encodeURIComponent(rev.orderItemId)}?${params.toString()}`);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader title="My Reviews" />
      <View style={styles.tabRow}>
        <Pressable
          onPress={() => setTab('product')}
          style={[styles.tabChip, tab === 'product' && styles.tabChipActive]}
        >
          <Ionicons
            name="medkit-outline"
            size={14}
            color={tab === 'product' ? colors.primaryContrast : colors.textSecondary}
          />
          <Text style={[styles.tabText, tab === 'product' && styles.tabTextActive]}>
            Product reviews ({total})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('store')}
          style={[styles.tabChip, tab === 'store' && styles.tabChipActive]}
        >
          <Ionicons
            name="storefront-outline"
            size={14}
            color={tab === 'store' ? colors.primaryContrast : colors.textSecondary}
          />
          <Text style={[styles.tabText, tab === 'store' && styles.tabTextActive]}>
            Store reviews ({storeReviews.length})
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 28) }]}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={colors.accentDark} />
            <Text style={styles.muted}>Loading your reviews…</Text>
          </View>
        ) : error ? (
          <View style={styles.centerState}>
            <Text style={styles.error}>{error}</Text>
            <PrimaryButton label="Retry" onPress={() => void loadAll(1, false)} style={{ marginTop: 10 }} />
          </View>
        ) : tab === 'product' ? (
          productReviews.length === 0 ? (
            <View style={styles.centerState}>
              <Ionicons name="star-outline" size={40} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No product reviews yet</Text>
              <Text style={styles.muted}>
                Open any delivered order and tap Rate & Review next to an individual medicine.
              </Text>
              <PrimaryButton label="View my orders" onPress={() => router.push('/orders')} style={{ marginTop: 12 }} />
              {storeReviews.length > 0 ? (
                <PrimaryButton
                  label={`View store reviews (${storeReviews.length})`}
                  variant="outline"
                  onPress={() => setTab('store')}
                  style={{ marginTop: 8 }}
                />
              ) : null}
            </View>
          ) : (
            <>
              {productReviews.map((review) => {
                const imgUri = !failedImages[review.id] ? resolveMediaUrl(review.productImageUrl) : '';
                const badge = statusBadgeStyle(review.status);
                const variantMeta = [review.productStrength, review.productUnitLabel].filter(Boolean).join(' · ');

                return (
                  <View key={review.id} style={[styles.card, shadows.soft]}>
                    {/* Daraz-style Prominent Product Header */}
                    <Pressable
                      disabled={!review.productId}
                      onPress={() => review.productId && router.push(`/product/${review.productId}`)}
                      style={styles.productHeader}
                    >
                      {imgUri ? (
                        <Image
                          source={{ uri: imgUri }}
                          style={styles.prodImg}
                          resizeMode="cover"
                          onError={() => setFailedImages((prev) => ({ ...prev, [review.id]: true }))}
                        />
                      ) : (
                        <View style={[styles.prodImg, styles.prodImgPlaceholder]}>
                          <Ionicons name="medkit-outline" size={26} color={colors.textMuted} />
                        </View>
                      )}
                      <View style={styles.productHeaderText}>
                        <Text style={styles.prodName} numberOfLines={2}>
                          {review.productName || 'Purchased medicine'}
                        </Text>
                        {variantMeta ? (
                          <Text style={styles.variantMeta} numberOfLines={1}>
                            {variantMeta}
                          </Text>
                        ) : null}
                        <View style={styles.metaLine}>
                          {review.storeName ? (
                            <View style={styles.storeTag}>
                              <Ionicons name="storefront-outline" size={12} color={colors.textSecondary} />
                              <Text style={styles.metaText} numberOfLines={1}>
                                {review.storeName}
                              </Text>
                            </View>
                          ) : null}
                          {review.orderNumber ? (
                            <Text style={styles.metaText} numberOfLines={1}>
                              Order {review.orderNumber}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      {review.productId ? (
                        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                      ) : null}
                    </Pressable>

                    <View style={styles.divider} />

                    {/* Rating & Moderation Status */}
                    <View style={styles.ratingRow}>
                      <View style={styles.starGroup}>
                        <StarRating value={review.rating} size={17} />
                        <Text style={styles.ratingNum}>{review.rating.toFixed(1)}</Text>
                      </View>
                      <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                        <Ionicons name={badge.icon} size={12} color={badge.text} />
                        <Text style={[styles.statusText, { color: badge.text }]}>{badge.label}</Text>
                      </View>
                    </View>

                    {/* Customer Review Comment */}
                    <Text style={styles.comment}>{review.comment}</Text>

                    {/* Customer Uploaded Photos */}
                    {review.photos.length > 0 ? (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.photoRow}
                      >
                        {review.photos.map((photoPath, idx) => {
                          const uri = resolveMediaUrl(photoPath) || photoPath;
                          return (
                            <Image
                              key={`${review.id}-p-${idx}`}
                              source={{
                                uri,
                                headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                              }}
                              style={styles.reviewPhoto}
                            />
                          );
                        })}
                      </ScrollView>
                    ) : null}

                    {/* Rejection Reason */}
                    {review.status === 'rejected' && review.moderationNotes ? (
                      <View style={styles.rejectBox}>
                        <Ionicons name="alert-circle-outline" size={14} color="#B91C1C" />
                        <Text style={styles.rejectNote}>Moderation note: {review.moderationNotes}</Text>
                      </View>
                    ) : null}

                    {/* Footer: Date & Edit Action */}
                    <View style={styles.cardFooter}>
                      <Text style={styles.dateMeta}>
                        Reviewed {new Date(review.createdAt).toLocaleDateString()}
                      </Text>
                      {review.canEdit ? (
                        <Pressable onPress={() => openEdit(review)} style={styles.editBtn}>
                          <Ionicons name="create-outline" size={14} color={colors.accentDark} />
                          <Text style={styles.editBtnText}>Edit Review</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })}

              {productReviews.length < total ? (
                <PrimaryButton
                  label={loadingMore ? 'Loading…' : 'Load more'}
                  variant="outline"
                  loading={loadingMore}
                  onPress={() => void loadAll(page + 1, true)}
                />
              ) : null}
            </>
          )
        ) : storeReviews.length === 0 ? (
          <View style={styles.centerState}>
            <Ionicons name="storefront-outline" size={38} color={colors.textMuted} />
            <Text style={styles.muted}>No store reviews yet.</Text>
          </View>
        ) : (
          storeReviews.map((review) => (
            <View key={review.id} style={[styles.card, shadows.soft]}>
              <View style={styles.storeHeader}>
                <View style={styles.storeIconBadge}>
                  <Ionicons name="storefront-outline" size={20} color={colors.accentDark} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.prodName} numberOfLines={1}>
                    {review.storeName}
                  </Text>
                  <Text style={styles.metaText}>
                    Order {review.orderNumber} · {review.orderStatus.replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.ratingRow}>
                <View style={styles.starGroup}>
                  <StarRating value={review.rating} size={16} />
                  <Text style={styles.ratingNum}>{review.rating.toFixed(1)}</Text>
                </View>
                <Text style={styles.dateMeta}>{new Date(review.createdAt).toLocaleDateString()}</Text>
              </View>
              <Text style={styles.comment}>{review.comment}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  tabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tabChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.primaryContrast,
  },
  scroll: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  centerState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: spacing.lg,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 10,
  },
  productHeader: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  prodImg: {
    width: 72,
    height: 72,
    borderRadius: radii.md,
    backgroundColor: colors.backgroundAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  prodImgPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  productHeaderText: {
    flex: 1,
    gap: 3,
  },
  prodName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  variantMeta: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  metaLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  storeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  starGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ratingNum: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  comment: {
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
  },
  photoRow: {
    gap: 8,
  },
  reviewPhoto: {
    width: 76,
    height: 76,
    borderRadius: radii.md,
    backgroundColor: colors.backgroundAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rejectBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderRadius: radii.md,
    padding: 8,
  },
  rejectNote: {
    flex: 1,
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '600',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  dateMeta: {
    fontSize: 12,
    color: colors.textMuted,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accentDark,
  },
  storeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  storeIconBadge: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  muted: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  error: {
    fontSize: 14,
    color: colors.danger,
    textAlign: 'center',
  },
});
