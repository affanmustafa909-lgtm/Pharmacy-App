import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleButton } from '@/components/CircleButton';
import { ProductVisual } from '@/components/ProductVisual';
import { useApp } from '@/context/AppContext';
import { formatMoney } from '@/lib/format';
import { loadCatalog, loadCategories, loadCompanies, loadSuggestions, lookupProductByCode } from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';
import type { Product, SearchSuggestion } from '@/types';

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const { refreshCatalog, selectedStoreId } = useApp();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [results, setResults] = useState<Product[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [company, setCompany] = useState<string | null>(null);
  const [barcode, setBarcode] = useState('');

  useFocusEffect(
    useCallback(() => {
      void refreshCatalog();
      void loadCategories()
        .then(setCategories)
        .catch(() => setCategories([]));
      void loadCompanies(selectedStoreId || undefined)
        .then(setCompanies)
        .catch(() => setCompanies([]));
    }, [refreshCatalog, selectedStoreId]),
  );

  useEffect(() => {
    let cancel = false;
    const timer = setTimeout(() => {
      void loadSuggestions(query.trim())
        .then((next) => {
          if (!cancel) setSuggestions(next);
        })
        .catch(() => {
          if (!cancel) setSuggestions([]);
        });
    }, 120);
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    let cancel = false;
    setStatus('loading');
    setError('');
    const timer = setTimeout(() => {
      void loadCatalog({
        q: query.trim() || undefined,
        storeId: selectedStoreId || undefined,
        category: category || undefined,
        brand: company || undefined,
      })
        .then((products) => {
          if (cancel) return;
          setResults(products);
          setStatus('ready');
        })
        .catch((err: unknown) => {
          if (cancel) return;
          setResults([]);
          setStatus('error');
          setError(err instanceof Error ? err.message : 'Could not load medicines');
        });
    }, 180);
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
  }, [query, selectedStoreId, category, company]);

  const runBarcodeLookup = async () => {
    const code = barcode.trim();
    if (!code) return;
    setStatus('loading');
    try {
      const product = await lookupProductByCode(code, selectedStoreId || undefined);
      router.push(`/product/${product.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No medicine matched this code');
      setStatus('error');
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <CircleButton icon="close" onPress={() => router.back()} />
        <View style={[styles.searchBar, shadows.soft]}>
          <Ionicons name="search" size={18} color={colors.textSecondary} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Search name, brand or generic…"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
        </View>
        <CircleButton icon="scan-outline" onPress={() => router.push('/scan')} />
      </View>

      <View style={[styles.searchBar, shadows.soft, { marginHorizontal: spacing.xl, marginBottom: 8 }]}>
        <Ionicons name="barcode-outline" size={18} color={colors.textSecondary} />
        <TextInput
          value={barcode}
          onChangeText={setBarcode}
          onSubmitEditing={() => void runBarcodeLookup()}
          placeholder="Enter barcode / QR / SKU"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          returnKeyType="search"
        />
        <Pressable onPress={() => void runBarcodeLookup()}>
          <Text style={styles.lookupBtn}>Go</Text>
        </Pressable>
      </View>

      {categories.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Pressable
            style={[styles.chip, !category && styles.chipOn]}
            onPress={() => setCategory(null)}
          >
            <Text style={[styles.chipText, !category && styles.chipTextOn]}>All</Text>
          </Pressable>
          {categories.map((name) => (
            <Pressable
              key={name}
              style={[styles.chip, category === name && styles.chipOn]}
              onPress={() => setCategory((prev) => (prev === name ? null : name))}
            >
              <Text style={[styles.chipText, category === name && styles.chipTextOn]}>{name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {companies.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Pressable
            style={[styles.chip, !company && styles.chipOn]}
            onPress={() => setCompany(null)}
          >
            <Text style={[styles.chipText, !company && styles.chipTextOn]}>All companies</Text>
          </Pressable>
          {companies.map((item) => (
            <Pressable
              key={item.id}
              style={[styles.chip, company === item.name && styles.chipOn]}
              onPress={() => setCompany((prev) => (prev === item.name ? null : item.name))}
            >
              <Text style={[styles.chipText, company === item.name && styles.chipTextOn]}>{item.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {suggestions.length > 0 && query.trim() ? (
        <View style={styles.suggestBox}>
          {suggestions.map((item) => (
            <Pressable
              key={`${item.type}-${item.label}`}
              onPress={() => setQuery(item.q)}
              style={styles.suggestRow}
            >
              <Text style={styles.suggestType}>{item.type}</Text>
              <Text style={styles.suggestLabel}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text style={styles.count}>
        {status === 'loading'
          ? 'Searching…'
          : `${results.length} product${results.length === 1 ? '' : 's'}`}
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: 40 }}
        ListEmptyComponent={
          status === 'ready' ? <Text style={styles.empty}>No medicines match these filters.</Text> : undefined
        }
        renderItem={({ item }) => (
          <Pressable style={[styles.row, shadows.soft]} onPress={() => router.push(`/product/${item.id}`)}>
            <ProductVisual product={item} style={styles.thumb} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>
                {[item.brand, item.category, item.storeName].filter(Boolean).join(' · ')}
              </Text>
              <Text style={styles.price}>
                {formatMoney(item.price)} · {item.inStock ? 'In stock' : 'Out of stock'}
              </Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    paddingHorizontal: 12,
    height: 46,
  },
  input: { flex: 1, color: colors.text, fontSize: 15 },
  lookupBtn: { color: colors.accentDark, fontWeight: '700' },
  chips: { paddingHorizontal: spacing.xl, gap: 8, paddingBottom: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.accentSoft, borderColor: colors.borderStrong },
  chipText: { color: colors.textSecondary, fontWeight: '600', fontSize: 12 },
  chipTextOn: { color: colors.accentDark },
  suggestBox: { paddingHorizontal: spacing.xl, marginBottom: 8 },
  suggestRow: { flexDirection: 'row', gap: 8, paddingVertical: 6 },
  suggestType: { color: colors.textMuted, width: 64, fontSize: 12, textTransform: 'uppercase' },
  suggestLabel: { color: colors.text, fontWeight: '600' },
  count: { paddingHorizontal: spacing.xl, color: colors.textSecondary, marginBottom: 8 },
  error: { paddingHorizontal: spacing.xl, color: colors.danger, marginBottom: 6 },
  empty: { color: colors.textSecondary, marginTop: 24, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: 12,
    marginBottom: 10,
  },
  thumb: { width: 72, height: 72, borderRadius: 14, overflow: 'hidden' },
  name: { fontWeight: '700', color: colors.text, fontSize: 16 },
  meta: { color: colors.textSecondary, marginTop: 2, fontSize: 12 },
  price: { marginTop: 4, fontWeight: '700', color: colors.text },
});
