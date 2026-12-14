import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProductCard } from '@/components/ProductCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { colors, spacing } from '@/theme';

export default function FavoritesScreen() {
  const insets = useSafeAreaInsets();
  const {
    favorites,
    favoritesStatus,
    favoritesError,
    products,
    refreshFavorites,
    authStatus,
  } = useApp();

  useFocusEffect(
    useCallback(() => {
      if (authStatus !== 'signedIn') return;
      void refreshFavorites().catch(() => undefined);
    }, [authStatus, refreshFavorites]),
  );

  const items = useMemo(
    () => products.filter((product) => favorites.includes(product.id)),
    [favorites, products],
  );

  const loading = favoritesStatus === 'loading' || favoritesStatus === 'idle';

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title="Favorites" />
      <ScrollView contentContainerStyle={styles.content}>
        {loading && favorites.length === 0 ? (
          <View style={styles.empty}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.meta}>Loading your saved medicines…</Text>
          </View>
        ) : favoritesError && favorites.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.meta}>{favoritesError}</Text>
            <PrimaryButton
              label="Try again"
              onPress={() => {
                void refreshFavorites().catch(() => undefined);
              }}
            />
          </View>
        ) : favorites.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.meta}>No favorites yet. Tap the heart on a medicine to save it.</Text>
            <PrimaryButton label="Browse medicines" onPress={() => router.replace('/')} />
          </View>
        ) : items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.meta}>
              {favorites.length} saved item{favorites.length === 1 ? '' : 's'} are not in the current
              pharmacy catalog. Switch store or refresh catalog, then open Favorites again.
            </Text>
            {favoritesError ? <Text style={styles.error}>{favoritesError}</Text> : null}
            <PrimaryButton label="Browse medicines" onPress={() => router.replace('/')} />
          </View>
        ) : (
          <View style={styles.grid}>
            {favoritesError ? <Text style={styles.error}>{favoritesError}</Text> : null}
            {items.map((product) => (
              <ProductCard key={product.id} product={product} width={280} />
            ))}
          </View>
        )}
        {items.length > 0 ? (
          <Pressable onPress={() => router.push('/search')}>
            <Text style={styles.link}>Search more medicines</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, gap: 16, paddingBottom: 40 },
  empty: { gap: 16 },
  meta: { color: colors.textSecondary, lineHeight: 20 },
  error: { color: colors.danger, fontWeight: '600', lineHeight: 20 },
  grid: { gap: 14, alignItems: 'center' },
  link: { color: colors.accentDark, fontWeight: '700', textAlign: 'center' },
});
