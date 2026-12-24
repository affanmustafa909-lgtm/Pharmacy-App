import { router } from '@/navigation/router';
import type { RootStackParamList } from '@/navigation/types';
import { useRoute, type RouteProp } from '@react-navigation/native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { StarRating } from '@/components/StarRating';
import { submitOrderReview, submitRiderReview } from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';

const COMMENT_MAX = 1000;

export default function WriteReviewScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'WriteReview'>>();
  const orderNumber = route.params?.orderNumber ?? '';
  const storeName = route.params?.storeName?.trim() || 'Pharmacy';
  const target = route.params?.target || 'store';
  const riderName = route.params?.riderName?.trim() || 'Rider';

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const remaining = COMMENT_MAX - comment.length;
  const canSubmit =
    Boolean(orderNumber) && rating >= 1 && comment.trim().length > 0 && !submitting && !success;

  const onSubmit = () => {
    if (!canSubmit) return;
    const trimmed = comment.trim();
    if (!trimmed) {
      setError('Write a review');
      return;
    }
    if (trimmed.length > COMMENT_MAX) {
      setError(`Review must be ${COMMENT_MAX} characters or fewer`);
      return;
    }
    setError('');
    setSubmitting(true);
    void (target === 'rider'
      ? submitRiderReview(orderNumber, { rating, comment: trimmed })
      : submitOrderReview(orderNumber, { rating, comment: trimmed }))
      .then((result) => {
        if (target === 'rider') {
          setSuccess(`Thanks! Your ${rating}-star rider review was saved.`);
        } else {
          const storeResult = result as Awaited<ReturnType<typeof submitOrderReview>>;
          setSuccess(`Thanks! Your ${storeResult.review.rating}-star review was saved. ${storeResult.review.storeName} is now rated ${storeResult.storeRating}.`);
        }
        setTimeout(() => {
          router.replace('/orders');
        }, 1200);
      })
      .catch((err: unknown) => {
        const apiErr = err as { message?: string; code?: string };
        if (apiErr?.code === 'REVIEW_EXISTS') {
          setError('You already reviewed this order.');
        } else if (apiErr?.code === 'ORDER_NOT_COMPLETED') {
          setError('You can review only after the order is delivered or collected.');
        } else {
          setError(apiErr?.message || (err instanceof Error ? err.message : 'Could not submit review'));
        }
      })
      .finally(() => {
        setSubmitting(false);
      });
  };

  if (!orderNumber) {
    return (
      <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
        <ScreenHeader title="Write review" />
        <View style={styles.content}>
          <Text style={styles.error}>Open an order from My orders to leave a review.</Text>
          <Pressable style={styles.submit} onPress={() => router.replace('/orders')}>
            <Text style={styles.submitText}>Back to orders</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title="Write review" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, shadows.soft]}>
            <Text style={styles.kicker}>{orderNumber}</Text>
            <Text style={styles.title}>{target === 'rider' ? riderName : storeName}</Text>
            <Text style={styles.meta}>How was your {target === 'rider' ? 'delivery rider' : 'pharmacy'} experience?</Text>

            <Text style={styles.label}>Rating</Text>
            <StarRating value={rating} onChange={setRating} interactive size={34} />
            {rating < 1 ? <Text style={styles.hint}>Tap a star to rate (required)</Text> : null}

            <Text style={[styles.label, { marginTop: spacing.lg }]}>Your review</Text>
            <TextInput
              style={styles.input}
              value={comment}
              onChangeText={(text) => setComment(text.slice(0, COMMENT_MAX))}
              placeholder="Share details about service, accuracy, and delivery"
              placeholderTextColor={colors.textMuted}
              multiline
              textAlignVertical="top"
              maxLength={COMMENT_MAX}
              editable={!submitting && !success}
            />
            <Text style={styles.counter}>{remaining} characters left</Text>

            {error ? <Text style={styles.error}>{error}</Text> : null}
            {success ? <Text style={styles.success}>{success}</Text> : null}

            <Pressable
              style={[styles.submit, (!canSubmit || Boolean(success)) && styles.submitDisabled]}
              disabled={!canSubmit || Boolean(success)}
              onPress={onSubmit}
            >
              {submitting ? (
                <ActivityIndicator color={colors.primaryContrast} />
              ) : (
                <Text style={styles.submitText}>{success ? 'Submitted' : 'Submit review'}</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingBottom: 40 },
  card: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg, gap: 8 },
  kicker: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  meta: { color: colors.textSecondary, fontSize: 13, marginBottom: spacing.sm },
  label: { fontWeight: '700', color: colors.text, marginTop: spacing.sm },
  hint: { color: colors.textMuted, fontSize: 12 },
  input: {
    minHeight: 120,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 15,
    lineHeight: 22,
  },
  counter: { alignSelf: 'flex-end', color: colors.textMuted, fontSize: 12 },
  error: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  success: { color: colors.accentDark, fontSize: 13, fontWeight: '600' },
  submit: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitDisabled: { opacity: 0.45 },
  submitText: { color: colors.primaryContrast, fontWeight: '700', fontSize: 16 },
});
