import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FlatList } from 'react-native-gesture-handler';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleButton } from '@/components/CircleButton';
import { ProductCard } from '@/components/ProductCard';
import {
  GlassCard,
  GlassEmptyState,
  GlassProductSkeleton,
} from '@/components/glass';
import { useApp } from '@/context/AppContext';
import { colors, radii, spacing, typography } from '@/theme';
import type { Product } from '@/types';

const PRODUCT_CARD_WIDTH = 270;
const PRODUCT_CARD_GAP = 16;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const {
    products,
    catalogStatus,
    catalogError,
    user,
    refreshCatalog,
    mobileConfig,
    selectedStore,
    unreadNotificationCount,
    refreshUnreadNotifications,
    authStatus,
  } = useApp();
  const quickActions = mobileConfig.quickActions;

  useFocusEffect(
    useCallback(() => {
      void refreshCatalog();
      if (authStatus === 'signedIn') {
        void refreshUnreadNotifications();
      }
    }, [refreshCatalog, refreshUnreadNotifications, authStatus]),
  );
  const displayName = user?.name ?? 'Hera';
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const locationLabel =
    selectedStore?.name?.trim() ||
    user?.city?.trim() ||
    'Your location';

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, 24) + 12, paddingBottom: 190 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(450)} style={styles.header}>
          <View style={styles.userRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{displayName}</Text>
              <Pressable
                style={styles.locationRow}
                onPress={() =>
                  selectedStore?.id
                    ? router.push(`/store/${encodeURIComponent(selectedStore.id)}`)
                    : router.push('/pharmacies')
                }
              >
                <Ionicons name="storefront" size={13} color={colors.text} />
                <Text style={styles.location}>
                  {selectedStore?.name
                    ? `Shopping at ${selectedStore.name}`
                    : locationLabel}
                </Text>
              </Pressable>
            </View>
            <CircleButton
              icon="notifications-outline"
              showDot={authStatus === 'signedIn' && unreadNotificationCount > 0}
              onPress={() => router.push('/notifications')}
            />
          </View>

          <View style={styles.heroRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroLight}>{mobileConfig.heroLight}</Text>
              <Text style={styles.heroBold}>{mobileConfig.heroBold}</Text>
            </View>
          </View>

          <Pressable onPress={() => router.push('/search')}>
            <GlassCard intensity="strong" padded={false} style={styles.searchBar}>
              <View style={styles.searchInner}>
                <Ionicons name="search" size={18} color={colors.textSecondary} />
                <Text style={styles.searchPlaceholder}>Search brand or generic name</Text>
              </View>
            </GlassCard>
          </Pressable>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(80).duration(450)} style={styles.actions}>
          {quickActions.map((action) => (
            <Pressable
              key={action.id}
              onPress={() => router.push(action.href as never)}
              style={({ pressed }) => [styles.actionWrap, pressed && { opacity: 0.88 }]}
            >
              <GlassCard intensity="soft" padded={false} style={styles.actionBtn}>
                <View style={styles.actionInner}>
                  <Ionicons name={action.icon as never} size={18} color={colors.primary} />
                  <Text style={styles.actionLabel}>{action.label}</Text>
                </View>
              </GlassCard>
            </Pressable>
          ))}
        </Animated.View>

        {(mobileConfig.healthTips?.length ?? 0) > 0 ? (
          <Animated.View entering={FadeInDown.delay(110).duration(450)} style={styles.tipsWrap}>
            <Text style={styles.sectionTitleInline}>Health tips</Text>
            {(mobileConfig.healthTips ?? []).map((tip) => (
              <GlassCard key={tip.id} intensity="soft" style={styles.tipCard}>
                <View style={styles.tipRow}>
                  <View style={styles.tipIcon}>
                    <Ionicons name={tip.icon as never} size={18} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tipTitle}>{tip.title}</Text>
                    <Text style={styles.tipBody}>{tip.body}</Text>
                  </View>
                </View>
              </GlassCard>
            ))}
          </Animated.View>
        ) : null}

        <Animated.View entering={FadeInDown.delay(140).duration(450)} style={styles.productsWrap}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Featured medicines</Text>
            <Pressable onPress={() => router.push('/search')}>
              <Text style={styles.viewAll}>View all</Text>
            </Pressable>
          </View>
          {catalogStatus === 'loading' ? (
            <View style={styles.skeletonRow}>
              <GlassProductSkeleton />
              <GlassProductSkeleton />
              <GlassProductSkeleton />
            </View>
          ) : null}
          {catalogStatus === 'error' ? (
            <GlassEmptyState
              icon="cloud-offline-outline"
              title="Could not load medicines"
              message={catalogError || 'Check your connection and try again.'}
              actionLabel="Retry"
              onAction={() => void refreshCatalog()}
            />
          ) : null}
          {catalogStatus === 'ready' && products.length === 0 ? (
            <GlassEmptyState
              icon="medical-outline"
              title="No medicines available"
              message="No medicines are available right now. Pull to refresh or try again shortly."
              actionLabel="Refresh"
              onAction={() => void refreshCatalog()}
            />
          ) : null}
          {catalogStatus === 'ready' && products.length > 0 ? (
            <FlatList
              data={products}
              keyExtractor={(item) => item.id}
              horizontal
              nestedScrollEnabled
              directionalLockEnabled
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              snapToInterval={PRODUCT_CARD_WIDTH + PRODUCT_CARD_GAP}
              snapToAlignment="start"
              disableIntervalMomentum
              contentContainerStyle={styles.products}
              renderItem={({ item }: { item: Product }) => (
                <ProductCard product={item} width={PRODUCT_CARD_WIDTH} />
              )}
            />
          ) : null}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    paddingHorizontal: spacing.xl,
  },
  header: {
    marginBottom: spacing.xl,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xxl,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.glassStrong,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.borderGlass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontWeight: '700',
    color: colors.accentDark,
  },
  userName: {
    fontSize: 15,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  location: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  heroLight: {
    ...typography.heroLight,
  },
  heroBold: {
    ...typography.hero,
  },
  searchBar: {
    marginTop: spacing.lg,
  },
  searchInner: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  searchPlaceholder: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: '500',
  },
  sectionHead: {
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  viewAll: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.accentDark,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.xxl,
  },
  actionWrap: {
    width: '47%',
    flexGrow: 1,
  },
  actionBtn: {
    minHeight: 54,
  },
  actionInner: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: spacing.lg,
  },
  actionLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  skeletonRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
  },
  tipsWrap: {
    gap: spacing.md,
    marginBottom: spacing.xxl,
  },
  sectionTitleInline: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  tipCard: {
    paddingVertical: 4,
  },
  tipRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  tipIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  tipBody: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  productsWrap: {
    marginHorizontal: -spacing.xl,
  },
  products: {
    paddingLeft: spacing.xl,
    paddingRight: spacing.xl,
  },
});
