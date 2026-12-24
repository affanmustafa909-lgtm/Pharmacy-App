import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard, GlassEmptyState } from '@/components/glass';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { buyAgain, createReorderReminder, loadMyOrders, loadMyReviews, resolveMediaUrl } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { colors, radii, spacing } from '@/theme';

type OrderRow = Awaited<ReturnType<typeof loadMyOrders>>[number];

function isReviewableStatus(status: string) {
  return status === 'delivered' || status === 'collected';
}

export default function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const { selectedStoreId, selectStoreForCheckout, replaceCart } = useApp();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [reviewedOrderNumbers, setReviewedOrderNumbers] = useState<Set<string>>(new Set());
  const [reviewsStatusKnown, setReviewsStatusKnown] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reviewsError, setReviewsError] = useState('');
  const [remindingKey, setRemindingKey] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setStatus('loading');
    setReviewsError('');
    setReviewsStatusKnown(false);
    void Promise.all([
      loadMyOrders(),
      loadMyReviews()
        .then((reviews) => ({ ok: true as const, reviews }))
        .catch((err: unknown) => {
          setReviewsError(err instanceof Error ? err.message : 'Could not load review status');
          return { ok: false as const, reviews: [] as Awaited<ReturnType<typeof loadMyReviews>> };
        }),
    ])
      .then(([nextOrders, reviewResult]) => {
        setOrders(nextOrders);
        setReviewedOrderNumbers(new Set(reviewResult.reviews.map((review) => review.orderNumber)));
        setReviewsStatusKnown(reviewResult.ok);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not load orders');
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const onBuyAgainCartFill = async (order: OrderRow) => {
    setBusyId(order.id);
    setMessage('');
    setError('');
    try {
      const result = await buyAgain(order.id, selectedStoreId || undefined);
      const available = result.lines.filter((line) => line.available && line.productId);
      const blocked = result.lines.filter((line) => !line.available);
      if (!available.length) {
        setMessage(
          blocked.length
            ? `Unavailable: ${blocked.map((line) => `${line.name}${line.reason ? ` (${line.reason})` : ''}`).join(', ')}`
            : 'None of those items are available right now.',
        );
        return;
      }
      // Await catalog switch before replaceCart so remap of the old cart cannot overwrite buy-again lines.
      if (result.storeId && result.storeId !== selectedStoreId) {
        await selectStoreForCheckout(result.storeId).catch(() => undefined);
      }
      replaceCart(
        available.map((line) => ({
          productId: line.productId!,
          quantity: line.quantity,
        })),
      );
      const rxNote = available.some((line) => line.rxRequired)
        ? ' Some items need a prescription before checkout.'
        : '';
      setMessage(
        blocked.length
          ? `Added ${available.length} item(s). Unavailable: ${blocked
              .map((line) => `${line.name}${line.reason ? ` (${line.reason})` : ''}`)
              .join(', ')}.${rxNote}`
          : `Cart updated with current prices and stock.${rxNote}`,
      );
      router.toCart();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not buy again');
    } finally {
      setBusyId(null);
    }
  };

  const remindOrder = (order: OrderRow) => {
    const key = `order:${order.id}`;
    setRemindingKey(key);
    setMessage('');
    const due = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    void createReorderReminder({
      medicine: `Order ${order.id}`,
      orderNumber: order.id,
      intervalDays: 30,
      dueAt: due.toISOString(),
    })
      .then(() => setMessage(`Reorder reminder set for ${order.id} in 30 days.`))
      .catch((err: unknown) =>
        setMessage(err instanceof Error ? err.message : 'Could not create reminder'),
      )
      .finally(() => setRemindingKey(null));
  };

  const remindItem = (order: OrderRow, item: OrderRow['items'][number]) => {
    const key = `${order.id}:${item.sku}`;
    setRemindingKey(key);
    setMessage('');
    const due = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    void createReorderReminder({
      medicine: item.name,
      productId: item.productId || undefined,
      orderNumber: order.id,
      intervalDays: 30,
      dueAt: due.toISOString(),
    })
      .then(() => setMessage(`Reorder reminder set for ${item.name}.`))
      .catch((err: unknown) =>
        setMessage(err instanceof Error ? err.message : 'Could not create reminder'),
      )
      .finally(() => setRemindingKey(null));
  };

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title="My orders" />
      <ScrollView contentContainerStyle={styles.content}>
        {message ? <Text style={styles.info}>{message}</Text> : null}
        {reviewsError ? <Text style={styles.meta}>{reviewsError}</Text> : null}
        {status === 'loading' ? <Text style={styles.meta}>Loading…</Text> : null}
        {status === 'error' ? (
          <View style={styles.errorBlock}>
            <Text style={styles.meta}>{error}</Text>
            <Pressable style={styles.retry} onPress={refresh}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        {status === 'ready' && orders.length === 0 ? (
          <GlassEmptyState
            icon="receipt-outline"
            title="No orders yet"
            message="Your pharmacy orders will appear here after checkout."
          />
        ) : null}
        {orders.map((order) => {
          const reviewable = isReviewableStatus(order.status);
          const alreadyReviewed = reviewedOrderNumbers.has(order.id);
          const trackable =
            order.status !== 'cancelled' &&
            order.status !== 'delivered' &&
            order.status !== 'collected';
          return (
            <GlassCard key={order.id} intensity="strong" style={styles.card}>
              <Text style={styles.kicker}>{order.id}</Text>
              <Text style={styles.title}>{order.storeName}</Text>
              <Text style={styles.meta}>
                {order.status.replaceAll('_', ' ')} · {order.itemCount} items · {formatMoney(order.total)}
                {order.paymentLabel ? ` · ${order.paymentLabel}` : ''}
              </Text>
              <View style={styles.itemList}>
                {order.items.map((item, idx) => {
                  const itemImg = resolveMediaUrl(item.imageUrl);
                  const rev = item.productReview;
                  const openProductReviewForm = (editMode: boolean) => {
                    if (!item.id) return;
                    const params = new URLSearchParams({
                      orderNumber: order.id,
                      productName: item.name,
                      quantity: String(item.quantity),
                    });
                    if (item.productId) params.set('productId', item.productId);
                    if (item.imageUrl) params.set('productImageUrl', item.imageUrl);
                    if (editMode && rev) {
                      params.set('reviewId', rev.id);
                      params.set('initialRating', String(rev.rating));
                      params.set('initialComment', rev.comment);
                      if (rev.photos?.length) params.set('initialPhotos', JSON.stringify(rev.photos));
                    }
                    router.push(`/reviews/write-product/${encodeURIComponent(item.id)}?${params.toString()}`);
                  };

                  return (
                    <View key={`${order.id}-${item.id || item.sku}-${idx}`} style={styles.itemRow}>
                      <View style={styles.itemHeaderRow}>
                        {itemImg ? (
                          <Image source={{ uri: itemImg }} style={styles.itemThumb} resizeMode="cover" />
                        ) : (
                          <View style={[styles.itemThumb, styles.itemThumbPlaceholder]}>
                            <Ionicons name="medkit-outline" size={18} color={colors.textMuted} />
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={styles.body}>
                            {item.name} ×{item.quantity}
                          </Text>
                          <Text style={styles.itemSub}>{formatMoney(item.lineTotal)}</Text>
                        </View>
                      </View>
                      <View style={styles.itemActions}>
                        <Pressable
                          onPress={() =>
                            router.push(
                              `/reorder/${encodeURIComponent(order.id)}?sku=${encodeURIComponent(item.sku)}`,
                            )
                          }
                        >
                          <Text style={styles.link}>Buy again</Text>
                        </Pressable>
                        <Pressable
                          disabled={remindingKey === `${order.id}:${item.sku}`}
                          onPress={() => remindItem(order, item)}
                        >
                          <Text style={styles.link}>
                            {remindingKey === `${order.id}:${item.sku}` ? 'Saving…' : 'Remind me'}
                          </Text>
                        </Pressable>
                        {reviewable && item.id && !rev ? (
                          <Pressable onPress={() => openProductReviewForm(false)} style={styles.rateChip}>
                            <Ionicons name="star-outline" size={12} color={colors.accentDark} />
                            <Text style={styles.rateChipText}>Rate & Review</Text>
                          </Pressable>
                        ) : null}
                        {reviewable && rev ? (
                          <View style={styles.itemReviewWrap}>
                            <Text style={styles.itemReviewStatus}>
                              {rev.rating}★ · {rev.status}
                            </Text>
                            {rev.canEdit ? (
                              <Pressable onPress={() => openProductReviewForm(true)}>
                                <Text style={styles.link}>Edit Review</Text>
                              </Pressable>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
              <View style={styles.row}>
                {trackable ? (
                  <Pressable
                    style={styles.btn}
                    onPress={() =>
                      router.push(`/track-order?orderNumber=${encodeURIComponent(order.id)}`)
                    }
                  >
                    <Text style={styles.btnText}>Track</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    style={styles.btn}
                    disabled={busyId === order.id}
                    onPress={() => void onBuyAgainCartFill(order)}
                  >
                    <Text style={styles.btnText}>{busyId === order.id ? 'Checking…' : 'Buy again'}</Text>
                  </Pressable>
                )}
                <Pressable
                  style={styles.btnSoft}
                  onPress={() =>
                    router.push(`/receipt?orderId=${encodeURIComponent(order.id)}`)
                  }
                >
                  <Text style={styles.btnSoftText}>View receipt</Text>
                </Pressable>
              </View>
              {trackable ? (
                <Pressable
                  style={styles.remindOrderBtn}
                  disabled={busyId === order.id}
                  onPress={() => void onBuyAgainCartFill(order)}
                >
                  <Ionicons name="refresh-outline" size={16} color={colors.accentDark} />
                  <Text style={styles.remindOrderText}>
                    {busyId === order.id ? 'Checking…' : 'Buy again (fill cart)'}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                style={styles.remindOrderBtn}
                disabled={remindingKey === `order:${order.id}`}
                onPress={() => remindOrder(order)}
              >
                <Ionicons name="alarm-outline" size={16} color={colors.accentDark} />
                <Text style={styles.remindOrderText}>
                  {remindingKey === `order:${order.id}`
                    ? 'Saving reminder…'
                    : 'Remind me to reorder this order'}
                </Text>
              </Pressable>
              {reviewable && reviewsStatusKnown ? (
                alreadyReviewed ? (
                  <View style={styles.reviewed}>
                    <Ionicons name="checkmark-circle" size={16} color={colors.accentDark} />
                    <Text style={styles.reviewedText}>Reviewed</Text>
                  </View>
                ) : (
                  <Pressable
                    style={styles.reviewBtn}
                    onPress={() => {
                      router.push(
                        `/reviews/write/${encodeURIComponent(order.id)}?target=rider&riderName=${encodeURIComponent(order.riderName || 'Rider')}&storeName=${encodeURIComponent(order.storeName)}`,
                      );
                    }}
                  >
                    <Ionicons name="star-outline" size={16} color={colors.accentDark} />
                    <Text style={styles.reviewBtnText}>Rate & review</Text>
                  </Pressable>
                )
              ) : null}
            </GlassCard>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: spacing.xl, gap: 12, paddingBottom: 40 },
  card: { gap: 6 },
  kicker: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  meta: { color: colors.textSecondary, fontSize: 13 },
  info: { color: colors.accentDark, fontWeight: '600', fontSize: 13 },
  body: { color: colors.textSecondary, lineHeight: 20, flex: 1 },
  itemList: { gap: 10, marginTop: 6 },
  itemRow: { gap: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border },
  itemHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemThumb: { width: 44, height: 44, borderRadius: radii.sm, backgroundColor: colors.backgroundAlt },
  itemThumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  itemSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  itemActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  rateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  rateChipText: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
  itemReviewWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemReviewStatus: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, textTransform: 'capitalize' },
  link: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  btn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: { color: colors.primaryContrast, fontWeight: '700' },
  btnSoft: {
    flex: 1,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnSoftText: { color: colors.accentDark, fontWeight: '700' },
  remindOrderBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingVertical: 11,
  },
  remindOrderText: { color: colors.accentDark, fontWeight: '700', fontSize: 13 },
  reviewBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.lg,
    paddingVertical: 11,
  },
  reviewBtnText: { color: colors.accentDark, fontWeight: '700' },
  reviewed: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingVertical: 11,
  },
  reviewedText: { color: colors.accentDark, fontWeight: '700' },
  errorBlock: { gap: 10 },
  retry: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});
