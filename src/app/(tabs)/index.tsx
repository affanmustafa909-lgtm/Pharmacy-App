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
          { paddingTop: insets.top + 10, paddingBottom: 156 },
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
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: spacing.xl },
  header: { marginBottom: 24 },
  userRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 25,
  },
  avatar: {
    width: 50, height: 50, borderRadius: 18,
    backgroundColor: '#DDF5EF', borderWidth: 1, borderColor: '#C5E9E1',
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '800', color: '#087F75' },
  userName: { fontSize: 16, color: '#315B56', fontWeight: '700' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  location: { fontSize: 14, fontWeight: '800', color: '#173F3A' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  heroLight: { ...typography.heroLight, fontSize: 25, lineHeight: 31, color: '#64827C' },
  heroBold: { ...typography.hero, fontSize: 27, lineHeight: 33, color: '#173F3A' },
  searchBar: {
    marginTop: 21, borderRadius: 19, borderWidth: 1,
    borderColor: '#D7EAE5', backgroundColor: '#FFFFFF',
    elevation: 3,
  },
  searchInner: {
    height: 56, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 18, gap: 12,
  },
  searchPlaceholder: { color: '#78928C', fontSize: 14, fontWeight: '500' },
  sectionHead: {
    paddingHorizontal: spacing.xl, marginBottom: 15,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: '#173F3A' },
  viewAll: { fontSize: 13, fontWeight: '800', color: '#078F83' },
  actions: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 11, marginBottom: 25,
  },
  actionWrap: { width: '47%', flexGrow: 1 },
  actionBtn: {
    minHeight: 62, borderRadius: 19, backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: '#D9ECE7', elevation: 2,
  },
  actionInner: {
    minHeight: 62, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 9, paddingHorizontal: 10,
  },
  actionLabel: { fontSize: 14, fontWeight: '700', color: '#244D47' },
  skeletonRow: { flexDirection: 'row', paddingHorizontal: spacing.xl, paddingBottom: spacing.md },
  tipsWrap: { gap: 11, marginBottom: 27 },
  sectionTitleInline: {
    fontSize: 19, fontWeight: '800', color: '#173F3A', marginBottom: 3,
  },
  tipCard: {
    paddingVertical: 10, paddingHorizontal: 13,
    borderRadius: 19, backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: '#DDEEE9', elevation: 2,
  },
  tipRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  tipIcon: {
    width: 42, height: 42, borderRadius: 15,
    backgroundColor: '#E2F6F0', alignItems: 'center', justifyContent: 'center',
  },
  tipTitle: { fontSize: 14, fontWeight: '800', color: '#204740' },
  tipBody: { marginTop: 4, fontSize: 12, lineHeight: 17, color: '#718A84' },
  productsWrap: { marginHorizontal: -spacing.xl },
  products: { paddingLeft: spacing.xl, paddingRight: spacing.xl, paddingBottom: 12 },
});
