import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import type { RootStackParamList } from '@/navigation/types';
import { useRoute, type RouteProp } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { buyAgain, createReorderReminder } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { colors, radii, shadows, spacing } from '@/theme';
import type { BuyAgainLine } from '@/types';

function priceDelta(line: BuyAgainLine) {
  if (line.price == null || line.previousPrice == null) return null;
  const delta = line.price - line.previousPrice;
  if (Math.abs(delta) < 0.005) return { label: 'Same price', tone: 'same' as const };
  if (delta > 0) return { label: `+${formatMoney(delta)}`, tone: 'up' as const };
  return { label: formatMoney(delta), tone: 'down' as const };
}

export default function ReorderScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'Reorder'>>();
  const orderNumber = route.params?.orderNumber ?? '';
  const focusSku = route.params?.sku;
  const { selectedStoreId, selectStoreForCheckout, cart, replaceCart } = useApp();

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [storeId, setStoreId] = useState(selectedStoreId || '');
  const [storeName, setStoreName] = useState('');
  const [lines, setLines] = useState<BuyAgainLine[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [confirming, setConfirming] = useState(false);
  const [remindingSku, setRemindingSku] = useState<string | null>(null);

  const refresh = useCallback(() => {
    if (!orderNumber) {
      setStatus('error');
      setError('Missing order number');
      return;
    }
    setStatus('loading');
    setError('');
    void buyAgain(orderNumber, selectedStoreId || undefined, focusSku)
      .then((result) => {
        setLines(result.lines);
        setStoreId(result.storeId);
        setStoreName(result.storeName || '');
        const nextSelected: Record<string, boolean> = {};
        for (const line of result.lines) {
          nextSelected[line.sku] = Boolean(line.available && line.productId);
        }
        setSelected(nextSelected);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not prepare reorder');
      });
  }, [orderNumber, selectedStoreId, focusSku]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const selectable = useMemo(
    () => lines.filter((line) => line.available && line.productId && selected[line.sku]),
    [lines, selected],
  );

  const onConfirm = () => {
    if (!selectable.length || confirming) return;
    setConfirming(true);
    setError('');
    setMessage('');
    void buyAgain(orderNumber, storeId || undefined, focusSku)
      .then(async (fresh) => {
        const bySku = new Map(fresh.lines.map((line) => [line.sku, line]));
        const approved = selectable
          .map((line) => bySku.get(line.sku))
          .filter((line): line is BuyAgainLine => Boolean(line?.available && line.productId));
        if (!approved.length) {
          setLines(fresh.lines);
          setMessage('None of the selected items are available anymore. Review the list.');
          return;
        }
        // Await catalog switch before replaceCart so remap of the old cart cannot overwrite reorder lines.
        if (fresh.storeId && fresh.storeId !== selectedStoreId) {
          await selectStoreForCheckout(fresh.storeId).catch(() => undefined);
        }
        const sameStore = !selectedStoreId || selectedStoreId === fresh.storeId;
        const merged = sameStore
          ? [
              ...cart.filter((item) => !approved.some((line) => line.productId === item.productId)),
              ...approved.map((line) => ({ productId: line.productId!, quantity: line.quantity })),
            ]
          : approved.map((line) => ({ productId: line.productId!, quantity: line.quantity }));
        replaceCart(merged);
        const blocked = fresh.lines.filter((line) => selected[line.sku] && !line.available);
        setMessage(
          blocked.length
            ? `Added ${approved.length} item(s). ${blocked.length} became unavailable.`
            : `Added ${approved.length} item(s) at current prices.`,
        );
        router.toCart();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not confirm reorder');
      })
      .finally(() => setConfirming(false));
  };

  const remind = (line: BuyAgainLine) => {
    setRemindingSku(line.sku);
    setError('');
    const due = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    void createReorderReminder({
      medicine: line.name,
      productId: line.productId,
      orderNumber,
      intervalDays: 30,
      dueAt: due.toISOString(),
    })
      .then(() => setMessage(`Reorder reminder set for ${line.name} in 30 days.`))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not create reminder');
      })
      .finally(() => setRemindingSku(null));
  };

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <ScreenHeader title={focusSku ? 'Buy again item' : 'Reorder review'} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>{orderNumber}</Text>
        {storeName ? <Text style={styles.meta}>Checking stock at {storeName}</Text> : null}
        {status === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
        {status === 'error' ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.info}>{message}</Text> : null}
        {error && status === 'ready' ? <Text style={styles.error}>{error}</Text> : null}

        {lines.map((line) => {
          const delta = priceDelta(line);
          const canSelect = Boolean(line.available && line.productId);
          const isOn = Boolean(selected[line.sku]);
          return (
            <View key={line.sku} style={[styles.card, shadows.soft, !canSelect && styles.cardMuted]}>
              <Pressable
                disabled={!canSelect}
                onPress={() => setSelected((prev) => ({ ...prev, [line.sku]: !prev[line.sku] }))}
                style={styles.cardMain}
              >
                <Ionicons
                  name={canSelect ? (isOn ? 'checkbox' : 'square-outline') : 'close-circle'}
                  size={22}
                  color={canSelect ? (isOn ? colors.accentDark : colors.textMuted) : colors.danger}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{line.name}</Text>
                  <Text style={styles.meta}>
                    Qty {line.quantity}
                    {line.rxRequired ? ' · Rx required' : ''}
                  </Text>
                  <Text style={styles.meta}>
                    Now {line.price != null ? formatMoney(line.price) : '—'}
                    {line.previousPrice != null ? ` · Was ${formatMoney(line.previousPrice)}` : ''}
                  </Text>
                  {delta ? (
                    <Text
                      style={[
                        styles.delta,
                        delta.tone === 'up' && { color: colors.danger },
                        delta.tone === 'down' && { color: colors.accentDark },
                      ]}
                    >
                      {delta.label}
                    </Text>
                  ) : null}
                  {!line.available ? (
                    <Text style={styles.warn}>{line.reason || 'Unavailable'}</Text>
                  ) : null}
                </View>
              </Pressable>
              <Pressable
                style={styles.remindBtn}
                disabled={remindingSku === line.sku}
                onPress={() => remind(line)}
              >
                <Text style={styles.remindText}>
                  {remindingSku === line.sku ? 'Saving…' : 'Remind me to reorder'}
                </Text>
              </Pressable>
            </View>
          );
        })}

        {status === 'ready' && lines.length === 0 ? (
          <Text style={styles.meta}>No items found for this reorder.</Text>
        ) : null}

        <PrimaryButton
          label={
            confirming
              ? 'Updating cart…'
              : selectable.length
                ? `Add ${selectable.length} to cart`
                : 'Select available items'
          }
          loading={confirming}
          disabled={!selectable.length}
          onPress={onConfirm}
          style={{ marginTop: 8 }}
        />
        <Pressable onPress={refresh} style={{ marginTop: 12, alignItems: 'center' }}>
          <Text style={styles.remindText}>Refresh availability</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, gap: 12, paddingBottom: 40 },
  kicker: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  meta: { color: colors.textSecondary, fontSize: 13 },
  info: { color: colors.accentDark, fontWeight: '600', fontSize: 13 },
  error: { color: colors.danger, fontWeight: '600', fontSize: 13 },
  card: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg, gap: 10 },
  cardMuted: { opacity: 0.92 },
  cardMain: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  title: { fontWeight: '700', color: colors.text, fontSize: 16 },
  delta: { marginTop: 2, fontWeight: '700', fontSize: 12, color: colors.textSecondary },
  warn: { marginTop: 4, color: colors.danger, fontWeight: '600', fontSize: 12 },
  remindBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  remindText: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
});
