import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleButton } from '@/components/CircleButton';
import { GlassCard, GlassEmptyState, GlassInput } from '@/components/glass';
import { ProductVisual } from '@/components/ProductVisual';
import { useApp } from '@/context/AppContext';
import { formatMoney } from '@/lib/format';
import {
  loadCatalog,
  loadCategories,
  loadCompanies,
  loadStrengths,
  loadStores,
  loadSuggestions,
  lookupProductByCode,
} from '@/lib/api';
import { colors, radii, spacing } from '@/theme';
import type { Pharmacy, Product, SearchSuggestion } from '@/types';

type StockFilter = 'all' | 'in' | 'out';

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { refreshCatalog, selectedStoreId } = useApp();
  const goBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    router.back();
  }, [navigation]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [company, setCompany] = useState<string | null>(null);
  const [barcode, setBarcode] = useState('');
  const [strength, setStrength] = useState('all');
  const [storeId, setStoreId] = useState(selectedStoreId ?? 'all');
  const [stock, setStock] = useState<StockFilter>('all');
  const [categories, setCategories] = useState<string[]>([]);
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const [strengths, setStrengths] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [stores, setStores] = useState<Pharmacy[]>([]);
  const [results, setResults] = useState<Product[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      void refreshCatalog();
      if (selectedStoreId) setStoreId(selectedStoreId);
      void loadCompanies(selectedStoreId || undefined)
        .then(setCompanies)
        .catch(() => setCompanies([]));
    }, [refreshCatalog, selectedStoreId]),
  );

  useEffect(() => {
    let cancel = false;
    void Promise.all([loadCategories(), loadStores(), loadStrengths(selectedStoreId || undefined)])
      .then(([nextCategories, nextStores, nextStrengths]) => {
        if (cancel) return;
        setCategories(nextCategories);
        setStores(nextStores);
        setStrengths(nextStrengths);
        if (selectedStoreId && nextStores.some((store) => store.id === selectedStoreId)) {
          setStoreId(selectedStoreId);
        }
      })
      .catch(() => {
        if (cancel) return;
        setCategories([]);
        setStores([]);
        setStrengths([]);
      });
    return () => {
      cancel = true;
    };
  }, [selectedStoreId]);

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
        storeId: storeId === 'all' ? undefined : storeId,
        category: category === 'all' ? undefined : category,
        brand: company || undefined,
        strength: strength === 'all' ? undefined : strength,
        inStock: stock === 'all' ? undefined : stock === 'in',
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
  }, [query, category, company, strength, storeId, stock]);

  const runBarcodeLookup = async () => {
    const code = barcode.trim();
    if (!code) return;
    setStatus('loading');
    try {
      const product = await lookupProductByCode(code, storeId === 'all' ? selectedStoreId || undefined : storeId);
      router.push(`/product/${product.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No medicine matched this code');
      setStatus('error');
    }
  };

  const activeFilters = useMemo(() => {
    const chips: string[] = [];
    if (category !== 'all') chips.push(category);
    if (company) chips.push(company);
    if (strength !== 'all') chips.push(strength);
    if (storeId !== 'all') {
      const store = stores.find((item) => item.id === storeId);
      if (store) chips.push(store.name);
    }
    if (stock === 'in') chips.push('In stock');
    if (stock === 'out') chips.push('Out of stock');
    return chips;
  }, [category, company, strength, storeId, stock, stores]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <CircleButton icon="close" onPress={goBack} />
        <View style={styles.searchFieldWrap}>
          <GlassInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Search brand or generic name..."
            leftIcon="search"
            style={styles.compactInput}
          />
        </View>
        <CircleButton icon="scan-outline" onPress={() => router.push('/scan')} />
      </View>

      <View style={styles.barcodeBar}>
        <View style={styles.barcodeInputWrap}>
          <GlassInput
          value={barcode}
          onChangeText={setBarcode}
          onSubmitEditing={() => void runBarcodeLookup()}
          placeholder="Enter barcode / QR / SKU"
          leftIcon="barcode-outline"
          returnKeyType="search"
          style={styles.compactInput}
          />
        </View>
        <Pressable onPress={() => void runBarcodeLookup()} style={styles.lookupPress}>
          <Text style={styles.lookupBtn}>Go</Text>
        </Pressable>
      </View>

      {suggestions.length > 0 && query.trim() ? (
        <GlassCard padded={false} intensity="strong" style={styles.suggestBox}>
          {suggestions.map((item, index) => (
            <Pressable
              key={`${item.type}-${item.label}`}
              onPress={() => setQuery(item.q)}
              style={[styles.suggestRow, index < suggestions.length - 1 && styles.suggestBorder]}
            >
              <Text style={styles.suggestType}>{item.type}</Text>
              <Text style={styles.suggestLabel}>{item.label}</Text>
            </Pressable>
          ))}
        </GlassCard>
      ) : null}

      <ScrollView
        horizontal
        style={styles.filterScroll}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
      >
        <FilterChip
          label="All categories"
          active={category === 'all'}
          onPress={() => setCategory('all')}
        />
        {categories.map((item) => (
          <FilterChip
            key={item}
            label={item}
            active={category === item}
            onPress={() => setCategory(item)}
          />
        ))}
      </ScrollView>

      {companies.length ? (
        <ScrollView
        horizontal
        style={styles.filterScroll}
        showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
        >
          <FilterChip label="All companies" active={!company} onPress={() => setCompany(null)} />
          {companies.map((item) => (
            <FilterChip
              key={item.id}
              label={item.name}
              active={company === item.name}
              onPress={() => setCompany((prev) => (prev === item.name ? null : item.name))}
            />
          ))}
        </ScrollView>
      ) : null}

      <ScrollView
        horizontal
        style={styles.filterScroll}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
      >
        <FilterChip label="Any strength" active={strength === 'all'} onPress={() => setStrength('all')} />
        {strengths.map((item) => (
          <FilterChip
            key={item}
            label={item}
            active={strength === item}
            onPress={() => setStrength(item)}
          />
        ))}
      </ScrollView>

      <ScrollView
        horizontal
        style={styles.filterScroll}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
      >
        <FilterChip label="All stores" active={storeId === 'all'} onPress={() => setStoreId('all')} />
        {stores.map((store) => (
          <FilterChip
            key={store.id}
            label={store.name}
            active={storeId === store.id}
            onPress={() => setStoreId(store.id)}
          />
        ))}
      </ScrollView>

      <ScrollView
        horizontal
        style={styles.filterScroll}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.filters, { marginBottom: spacing.md }]}
      >
        <FilterChip label="Any stock" active={stock === 'all'} onPress={() => setStock('all')} />
        <FilterChip label="In stock" active={stock === 'in'} onPress={() => setStock('in')} />
        <FilterChip label="Out of stock" active={stock === 'out'} onPress={() => setStock('out')} />
      </ScrollView>

      <Text style={styles.count}>
        {status === 'loading'
          ? 'Filteringâ€¦'
          : `${results.length} product${results.length === 1 ? '' : 's'}${
              activeFilters.length ? ` Â· ${activeFilters.join(' Â· ')}` : ''
            }`}
      </Text>

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          status === 'loading' ? (
            <Text style={styles.empty}>Loading medicinesâ€¦</Text>
          ) : (
            <GlassEmptyState
              icon={status === 'error' ? 'cloud-offline-outline' : 'search-outline'}
              title={status === 'error' ? 'Could not load results' : 'No matches'}
              message={
                status === 'error'
                  ? error
                  : query || activeFilters.length
                    ? 'No products match these filters.'
                    : 'No medicines are available right now.'
              }
            />
          )
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/product/${item.id}`)}>
            <GlassCard intensity="soft" style={styles.row}>
              <ProductVisual product={item} compact style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.meta}>
                  {[item.genericName || item.brand, item.strength, item.unitLabel].filter(Boolean).join(' Â· ')}
                  {item.inStock ? '' : ' Â· Out of stock'}
                  {item.rxRequired ? ' Â· Rx' : ''}
                </Text>
                <Text style={styles.price}>{formatMoney(item.price)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </GlassCard>
          </Pressable>
        )}
      />
    </View>
  );
}

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active && styles.chipActive,
        pressed && styles.chipPressed,
      ]}
    >
      <Text
        style={[styles.chipText, active && styles.chipTextActive]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.md,
    zIndex: 20,
    elevation: 20,
  },
  searchFieldWrap: {
    flex: 1,
  },
  compactInput: {
    paddingVertical: 10,
    fontSize: 15,
  },
  barcodeBar: {
    marginHorizontal: spacing.xl,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  barcodeInputWrap: {
    flex: 1,
  },
  lookupPress: {
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  lookupBtn: {
    color: colors.accentDark,
    fontWeight: '700',
  },
  suggestBox: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.sm,
  },
  suggestRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  suggestBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderGlass,
  },
  suggestType: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accentDark,
    textTransform: 'uppercase',
    width: 58,
  },
  suggestLabel: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
    fontWeight: '600',
  },
  filterScroll: {
    height: 48,
    flexGrow: 0,
    flexShrink: 0,
    marginBottom: 2,
  },
  filters: {
    height: 48,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    gap: 8,
  },
  chip: {
    height: 36,
    minHeight: 36,
    paddingHorizontal: 15,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCECE9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: '#159F95',
    borderColor: '#159F95',
  },
  chipPressed: {
    opacity: 0.78,
  },
  chipText: {
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
    fontWeight: '600',
    color: '#526B68',
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  count: {
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.sm,
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  list: {
    paddingHorizontal: spacing.xl,
    paddingBottom: 40,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: spacing.md,
  },
  thumb: {
    width: 64,
    minHeight: 64,
  },
  name: {
    fontWeight: '700',
    color: colors.text,
  },
  meta: {
    marginTop: 2,
    color: colors.textSecondary,
    fontSize: 12,
  },
  price: {
    marginTop: 4,
    fontWeight: '700',
    color: colors.text,
  },
  empty: {
    textAlign: 'center',
    marginTop: 40,
    color: colors.textSecondary,
  },
});


