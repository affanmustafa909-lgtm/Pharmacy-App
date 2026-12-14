import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { StarRating } from '@/components/StarRating';
import { loadMyReviews } from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';
import type { StoreReview } from '@/types';

function formatReviewDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function MyReviewsScreen() {
  const insets = useSafeAreaInsets();
  const [reviews, setReviews] = useState<StoreReview[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  const refresh = useCallback(() => {
    setStatus('loading');
    setError('');
    void loadMyReviews()
      .then((next) => {
        setReviews(next);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not load reviews');
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title="My reviews" />
      <ScrollView contentContainerStyle={styles.content}>
        {status === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
        {status === 'error' ? (
          <View style={styles.errorBlock}>
            <Text style={styles.meta}>{error}</Text>
            <Pressable style={styles.retry} onPress={refresh}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        {status === 'ready' && reviews.length === 0 ? (
          <Text style={styles.meta}>You have not reviewed any orders yet.</Text>
        ) : null}
        {reviews.map((review) => (
          <View key={review.id} style={[styles.card, shadows.soft]}>
            <Text style={styles.kicker}>{review.orderNumber}</Text>
            <Text style={styles.title}>{review.storeName}</Text>
            <StarRating value={review.rating} size={18} />
            <Text style={styles.comment}>{review.comment}</Text>
            <Text style={styles.meta}>{formatReviewDate(review.createdAt)}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg, gap: 8 },
  kicker: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  comment: { color: colors.text, fontSize: 14, lineHeight: 20 },
  meta: { color: colors.textSecondary, fontSize: 13 },
  errorBlock: { gap: 12 },
  retry: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  retryText: { color: colors.accentDark, fontWeight: '700' },
});
