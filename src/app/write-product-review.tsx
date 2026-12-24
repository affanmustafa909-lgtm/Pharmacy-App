import { router } from '@/navigation/router';
import type { RootStackParamList } from '@/navigation/types';
import { useRoute, type RouteProp } from '@react-navigation/native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StarRating } from '@/components/StarRating';
import {
  getCustomerToken,
  resolveMediaUrl,
  submitProductReview,
  updateProductReview,
  type ReviewPhotoUpload,
} from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';

const COMMENT_MAX = 1000;
const MAX_PHOTOS = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very good',
  5: 'Excellent',
};

export default function WriteProductReviewScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'WriteProductReview'>>();
  const {
    orderItemId,
    orderNumber = '',
    productId,
    productName = 'Product',
    productImageUrl = '',
    quantity,
    reviewId,
    initialRating = 0,
    initialComment = '',
    initialPhotos,
  } = route.params ?? {};

  const isEditing = Boolean(reviewId);

  const parsedInitialPhotos = useMemo<string[]>(() => {
    if (!initialPhotos) return [];
    try {
      const parsed = JSON.parse(initialPhotos) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter((v): v is string => typeof v === 'string' && v.length > 0)
        : [];
    } catch {
      return [];
    }
  }, [initialPhotos]);

  const [rating, setRating] = useState(initialRating);
  const [comment, setComment] = useState(initialComment);
  const [existingPhotos, setExistingPhotos] = useState<string[]>(parsedInitialPhotos);
  const [newPhotos, setNewPhotos] = useState<ReviewPhotoUpload[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [authToken, setAuthToken] = useState<string | null>(null);

  useEffect(() => {
    setAuthToken(getCustomerToken());
  }, []);

  const resolvedProductImg = resolveMediaUrl(productImageUrl);
  const totalPhotos = existingPhotos.length + newPhotos.length;

  const pickPhotos = async () => {
    setError('');
    const remaining = MAX_PHOTOS - totalPhotos;
    if (remaining <= 0) {
      setError(`You can attach up to ${MAX_PHOTOS} photos.`);
      return;
    }
    const result = await launchImageLibrary({
      mediaType: 'photo',
      quality: 0.8,
      selectionLimit: remaining,
    });
    if (result.didCancel) return;
    if (result.errorMessage) {
      setError(result.errorMessage);
      return;
    }
    const assets = result.assets ?? [];
    const valid: ReviewPhotoUpload[] = [];
    for (const asset of assets) {
      if (!asset.uri) continue;
      if (asset.fileSize && asset.fileSize > MAX_FILE_BYTES) {
        setError('Each photo must be 5 MB or smaller.');
        continue;
      }
      const mime = (asset.type || 'image/jpeg').toLowerCase();
      if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime)) {
        setError('Only JPG, PNG, and WebP photos are supported.');
        continue;
      }
      valid.push({
        uri: asset.uri,
        name: asset.fileName || `review-${Date.now()}.jpg`,
        type: mime,
      });
    }
    if (valid.length > 0) {
      setNewPhotos((prev) => [...prev, ...valid].slice(0, MAX_PHOTOS - existingPhotos.length));
    }
  };

  const submit = async () => {
    if (submitting || success) return;
    setError('');
    if (!orderItemId) {
      setError('Missing order item details.');
      return;
    }
    if (rating < 1 || rating > 5) {
      setError('Select a star rating from 1 to 5.');
      return;
    }
    const trimmed = comment.trim();
    if (!trimmed) {
      setError('Please write your review about this product.');
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && reviewId) {
        await updateProductReview(reviewId, {
          rating,
          comment: trimmed,
          existingPhotos,
          newPhotos,
        });
        setSuccess('Your review was updated and sent for moderation.');
      } else {
        await submitProductReview(orderItemId, {
          rating,
          comment: trimmed,
          photos: newPhotos,
        });
        setSuccess('Thank you! Your review was submitted for moderation.');
      }
      setTimeout(() => {
        router.replace('/reviews');
      }, 1100);
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (code === 'REVIEW_EXISTS') {
        setError('You have already reviewed this product for this order.');
      } else if (code === 'ORDER_NOT_COMPLETED') {
        setError('Only delivered or collected orders can be reviewed.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not submit your review.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!orderItemId) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <ScreenHeader title="Rate & Review" />
        <View style={styles.center}>
          <Text style={styles.emptyText}>Open a delivered order to review a purchased product.</Text>
          <PrimaryButton label="Back to orders" onPress={() => router.back()} style={{ marginTop: 14 }} />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title={isEditing ? 'Edit Review' : 'Rate & Review'} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 28) }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.productCard, shadows.soft]}>
          {resolvedProductImg ? (
            <Image source={{ uri: resolvedProductImg }} style={styles.productImg} resizeMode="cover" />
          ) : (
            <View style={[styles.productImg, styles.productImgPlaceholder]}>
              <Ionicons name="medkit-outline" size={26} color={colors.textMuted} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.productName} numberOfLines={2}>
              {productName}
            </Text>
            <Text style={styles.productMeta}>
              {orderNumber ? `Order ${orderNumber}` : 'Purchased item'}
              {quantity ? ` · Qty ${quantity}` : ''}
            </Text>
            {productId ? (
              <Pressable onPress={() => router.push(`/product/${productId}`)} hitSlop={8}>
                <Text style={styles.viewProductLink}>View product</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={[styles.card, shadows.soft]}>
          <Text style={styles.sectionTitle}>How was this product?</Text>
          <View style={styles.starsWrap}>
            <StarRating value={rating} onChange={setRating} interactive size={36} />
            <Text style={styles.ratingHint}>
              {rating > 0 ? RATING_LABELS[rating] : 'Tap a star to rate'}
            </Text>
          </View>

          <Text style={styles.label}>Write your review</Text>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="Share product quality, packaging, expiry freshness, or delivery experience..."
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={COMMENT_MAX}
            style={styles.input}
            textAlignVertical="top"
            editable={!submitting}
          />
          <Text style={styles.counter}>
            {comment.length}/{COMMENT_MAX}
          </Text>

          <View style={styles.photoHeader}>
            <View>
              <Text style={styles.label}>Add photos (optional)</Text>
              <Text style={styles.photoSub}>Up to {MAX_PHOTOS} photos · JPG, PNG, WebP (max 5 MB each)</Text>
            </View>
            {totalPhotos < MAX_PHOTOS ? (
              <Pressable onPress={pickPhotos} style={styles.addPhotoBtn} disabled={submitting}>
                <Ionicons name="camera-outline" size={18} color={colors.accentDark} />
                <Text style={styles.addPhotoText}>Add</Text>
              </Pressable>
            ) : null}
          </View>

          {totalPhotos > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoStrip}>
              {existingPhotos.map((path, idx) => {
                const uri = resolveMediaUrl(path) || path;
                return (
                  <View key={`ex-${idx}-${path}`} style={styles.photoThumbWrap}>
                    <Image
                      source={{
                        uri,
                        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                      }}
                      style={styles.photoThumb}
                    />
                    <Pressable
                      onPress={() => setExistingPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      style={styles.removePhotoBtn}
                      hitSlop={8}
                    >
                      <Ionicons name="close" size={14} color="#fff" />
                    </Pressable>
                  </View>
                );
              })}
              {newPhotos.map((photo, idx) => (
                <View key={`new-${idx}-${photo.uri}`} style={styles.photoThumbWrap}>
                  <Image source={{ uri: photo.uri }} style={styles.photoThumb} />
                  <Pressable
                    onPress={() => setNewPhotos((prev) => prev.filter((_, i) => i !== idx))}
                    style={styles.removePhotoBtn}
                    hitSlop={8}
                  >
                    <Ionicons name="close" size={14} color="#fff" />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {success ? <Text style={styles.success}>{success}</Text> : null}

          {submitting ? (
            <View style={styles.uploadingRow}>
              <ActivityIndicator color={colors.accentDark} size="small" />
              <Text style={styles.uploadingText}>
                {newPhotos.length > 0 ? 'Uploading photos and saving review...' : 'Submitting review...'}
              </Text>
            </View>
          ) : null}

          <PrimaryButton
            label={isEditing ? 'Save Review Changes' : 'Submit Review'}
            loading={submitting}
            onPress={submit}
            style={{ marginTop: 16 }}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  productImg: {
    width: 68,
    height: 68,
    borderRadius: radii.md,
    backgroundColor: colors.backgroundAlt,
  },
  productImgPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  productMeta: {
    marginTop: 3,
    fontSize: 12,
    color: colors.textSecondary,
  },
  viewProductLink: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '700',
    color: colors.accentDark,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  starsWrap: {
    alignItems: 'center',
    gap: 8,
    marginVertical: 14,
  },
  ratingHint: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.accentDark,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 6,
  },
  input: {
    minHeight: 118,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    padding: 12,
    fontSize: 14,
    color: colors.text,
  },
  counter: {
    marginTop: 4,
    textAlign: 'right',
    fontSize: 11,
    color: colors.textMuted,
  },
  photoHeader: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  photoSub: {
    fontSize: 11,
    color: colors.textMuted,
  },
  addPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.accentDark,
    backgroundColor: colors.accentSoft,
  },
  addPhotoText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accentDark,
  },
  photoStrip: {
    gap: 10,
    paddingTop: 12,
  },
  photoThumbWrap: {
    position: 'relative',
  },
  photoThumb: {
    width: 78,
    height: 78,
    borderRadius: radii.md,
    backgroundColor: colors.backgroundAlt,
  },
  removePhotoBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  uploadingText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  error: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: '600',
    color: colors.danger,
  },
  success: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: '700',
    color: colors.accentDark,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyText: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
