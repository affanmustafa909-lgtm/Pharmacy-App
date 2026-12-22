import { RouteProp, useRoute } from '@react-navigation/native';
import { router } from '@/navigation/router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { QuantityStepper } from '@/components/QuantityStepper';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import {
  createSubscription,
  loadSubscription,
  loadSubscriptionMedicines,
  updateSubscription,
  type SubscriptionFrequency,
} from '@/lib/api';
import { formatMoney } from '@/lib/format';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radii, spacing } from '@/theme';
import type { Product } from '@/types';

type SelectedItem = { product: Product; quantity: number };

function defaultDate(frequency: SubscriptionFrequency) {
  const date = new Date();
  if (frequency === 'weekly') date.setDate(date.getDate() + 7);
  else date.setMonth(date.getMonth() + 1);
  return date.toISOString().slice(0, 10);
}

export default function SubscriptionFormScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'SubscriptionForm'>>();
  const editingId = route.params?.id;
  const { addresses, selectedAddressId } = useApp();
  const [name, setName] = useState('Medicine subscription');
  const [frequency, setFrequency] = useState<SubscriptionFrequency>('monthly');
  const [addressId, setAddressId] = useState(selectedAddressId || addresses[0]?.id || '');
  const [nextRefillAt, setNextRefillAt] = useState(defaultDate('monthly'));
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selected, setSelected] = useState<SelectedItem[]>([]);
  const [loading, setLoading] = useState(Boolean(editingId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (addressId) return;
    const next = selectedAddressId || addresses[0]?.id || '';
    if (next) setAddressId(next);
  }, [addressId, addresses, selectedAddressId]);

  useEffect(() => {
    if (!editingId) return;
    setLoading(true);
    void loadSubscription(editingId)
      .then((item) => {
        setName(item.name);
        setFrequency(item.frequency);
        setAddressId(item.addressId || '');
        setNextRefillAt(item.nextRefillAt.slice(0, 10));
        setSelected(
          item.items.map((row) => ({
            quantity: row.quantity,
            product: {
              id: row.productId,
              name: row.name,
              brand: '',
              price: row.price,
              unitLabel: '',
              packSize: '',
              description: '',
              longDescription: '',
              category: '',
              inStock: true,
              cardTone: 'mint',
              bottleTone: colors.accent,
              storeId: row.storeId,
              storeName: row.storeName,
              rxRequired: row.rxRequired,
            },
          })),
        );
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load subscription'))
      .finally(() => setLoading(false));
  }, [editingId]);

  useEffect(() => {
    const handle = setTimeout(() => {
      setSearching(true);
      setSearchError('');
      void loadSubscriptionMedicines(query.trim())
        .then(setResults)
        .catch((err: unknown) => {
          setResults([]);
          setSearchError(err instanceof Error ? err.message : 'Could not search medicines');
        })
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(handle);
  }, [query]);

  const selectedIds = useMemo(() => new Set(selected.map((item) => item.product.id)), [selected]);

  const save = async () => {
    if (!addressId) {
      setError('Choose a delivery address');
      return;
    }
    if (!selected.length) {
      setError('Add at least one medicine');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextRefillAt.trim())) {
      setError('Enter the next refill date as YYYY-MM-DD');
      return;
    }
    const refillDate = new Date(`${nextRefillAt.trim()}T09:00:00`);
    if (Number.isNaN(refillDate.getTime())) {
      setError('Choose a valid refill date');
      return;
    }
    setSaving(true);
    setError('');
    const payload = {
      name: name.trim() || 'Medicine subscription',
      frequency,
      addressId,
      nextRefillAt: refillDate.toISOString(),
      items: selected.map((item) => ({ productId: item.product.id, quantity: item.quantity })),
    };
    try {
      const saved = editingId
        ? await updateSubscription(editingId, payload)
        : await createSubscription(payload);
      router.replace(`/subscriptions/${saved.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save subscription');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <ScreenHeader title={editingId ? 'Edit subscription' : 'New subscription'} />
      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.label}>Name</Text>
          <TextInput value={name} onChangeText={setName} style={styles.input} placeholder="Monthly medicines" />

          <Text style={styles.label}>Schedule</Text>
          <View style={styles.chipRow}>
            {(['weekly', 'monthly'] as const).map((value) => (
              <Pressable
                key={value}
                style={[styles.chip, frequency === value && styles.chipOn]}
                onPress={() => {
                  setFrequency(value);
                  if (!editingId) setNextRefillAt(defaultDate(value));
                }}
              >
                <Text style={[styles.chipText, frequency === value && styles.chipTextOn]}>
                  {value === 'weekly' ? 'Weekly' : 'Monthly'}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Next refill date</Text>
          <TextInput
            value={nextRefillAt}
            onChangeText={setNextRefillAt}
            style={styles.input}
            placeholder="YYYY-MM-DD"
          />

          <Text style={styles.label}>Delivery address</Text>
          {addresses.length === 0 ? (
            <Pressable onPress={() => router.push('/addresses')}>
              <Text style={styles.link}>Add a delivery address</Text>
            </Pressable>
          ) : (
            addresses.map((address) => (
              <Pressable
                key={address.id}
                style={[styles.address, addressId === address.id && styles.addressOn]}
                onPress={() => setAddressId(address.id)}
              >
                <Text style={styles.addressTitle}>{address.label}</Text>
                <Text style={styles.meta}>{address.line}</Text>
              </Pressable>
            ))
          )}

          <Text style={styles.label}>Medicines</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            style={styles.input}
            placeholder="Search medicines"
          />
          {searching ? <ActivityIndicator color={colors.accent} /> : null}
          {searchError ? <Text style={styles.error}>{searchError}</Text> : null}
          {!searching && !searchError && results.filter((product) => !selectedIds.has(product.id)).length === 0 ? (
            <Text style={styles.meta}>No matching medicines are available for subscription.</Text>
          ) : null}
          {results
            .filter((product) => !selectedIds.has(product.id))
            .slice(0, 8)
            .map((product) => (
              <Pressable
                key={product.id}
                style={styles.result}
                onPress={() => {
                  setSelected((prev) => [...prev, { product, quantity: 1 }]);
                  setQuery('');
                }}
              >
                <Text style={styles.resultName}>{product.name}</Text>
                <Text style={styles.meta}>
                  {formatMoney(product.price)}
                  {product.storeName ? ` · ${product.storeName}` : ''}
                </Text>
              </Pressable>
            ))}

          {selected.map((item) => (
            <View key={item.product.id} style={styles.selected}>
              <View style={{ flex: 1 }}>
                <Text style={styles.resultName}>{item.product.name}</Text>
                <Text style={styles.meta}>{formatMoney(item.product.price)}</Text>
                <Pressable
                  onPress={() =>
                    setSelected((prev) => prev.filter((row) => row.product.id !== item.product.id))
                  }
                >
                  <Text style={styles.remove}>Remove</Text>
                </Pressable>
              </View>
              <QuantityStepper
                value={item.quantity}
                onChange={(quantity) =>
                  setSelected((prev) =>
                    prev.map((row) => (row.product.id === item.product.id ? { ...row, quantity } : row)),
                  )
                }
              />
            </View>
          ))}

          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable style={styles.saveBtn} onPress={() => void save()} disabled={saving}>
            <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save subscription'}</Text>
          </Pressable>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, gap: 10, paddingBottom: 40 },
  label: { marginTop: 6, fontWeight: '700', color: colors.text },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  chipText: { color: colors.textSecondary, fontWeight: '600' },
  chipTextOn: { color: colors.accentDark },
  address: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  addressOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  addressTitle: { fontWeight: '700', color: colors.text },
  meta: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  result: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: 12,
  },
  resultName: { fontWeight: '700', color: colors.text },
  selected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: 12,
  },
  remove: { marginTop: 6, color: colors.danger, fontWeight: '700', fontSize: 12 },
  link: { color: colors.accentDark, fontWeight: '700' },
  error: { color: colors.danger, fontWeight: '600' },
  saveBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveText: { color: colors.primaryContrast, fontWeight: '700' },
});
