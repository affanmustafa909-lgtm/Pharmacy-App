import { HeraAlert as Alert } from '@/context/HeraAlert';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import React, { useCallback, useState } from 'react';
import { 
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleButton } from '@/components/CircleButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useApp } from '@/context/AppContext';
import {
  deleteAllScanHistory,
  deleteScanHistoryItem,
  loadScanHistory,
  type ScanHistoryItem,
} from '@/lib/api';
import { loadOfflineQueue } from '@/lib/offlineScanner';
import { colors, radii, shadows, spacing } from '@/theme';

function statusTone(status: string) {
  switch (status) {
    case 'exact':
      return { bg: colors.chipTeal, fg: colors.chipTealText };
    case 'possible':
      return { bg: colors.chipOrange, fg: colors.chipOrangeText };
    case 'pending_review':
      return { bg: colors.chipPurple, fg: colors.chipPurpleText };
    default:
      return { bg: '#FEE2E2', fg: '#B91C1C' };
  }
}

function methodIcon(method: string): React.ComponentProps<typeof Ionicons>['name'] {
  if (/barcode/i.test(method)) return 'barcode-outline';
  if (/search|manual/i.test(method)) return 'search-outline';
  return 'camera-outline';
}

function statusLabel(status: string) {
  switch (status) {
    case 'exact':
      return 'Exact';
    case 'possible':
      return 'Possible';
    case 'pending_review':
      return 'Pending review';
    case 'unidentified':
      return 'Unidentified';
    case 'failed':
      return 'Failed';
    default:
      return status;
  }
}

export default function ScanHistoryScreen() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated, user } = useApp();
  const [items, setItems] = useState<ScanHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [total, setTotal] = useState(0);

  const refresh = useCallback(() => {
    if (!isAuthenticated) {
      setLoading(false);
      setError('Sign in to view your scan history.');
      setItems([]);
      return;
    }
    setLoading(true);
    setError('');
    void Promise.all([
      loadScanHistory(1, 50).catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not load scan history');
        return { total: 0, items: [] as ScanHistoryItem[] };
      }),
      user?.id ? loadOfflineQueue(user.id) : Promise.resolve([]),
    ])
      .then(([payload, queued]) => {
        const queuedRows: ScanHistoryItem[] = queued.map((q) => ({
          id: `offline-${q.clientId}`,
          method: q.method,
          status: q.status,
          barcode: q.barcode ?? null,
          queryText: q.queryText ?? '',
          matchLabel: `${q.matchLabel || 'Offline scan'} (Pending sync)`,
          storeId: q.storeId ?? null,
          createdAt: q.createdAt,
          product: null,
          medicine: null,
          pendingMedicine: null,
        }));
        setItems([...queuedRows.reverse(), ...payload.items]);
        setTotal(payload.total + queuedRows.length);
      })
      .finally(() => setLoading(false));
  }, [isAuthenticated, user?.id]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const removeOne = (id: string) => {
    Alert.alert('Delete scan', 'Remove this scan from your history?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteScanHistoryItem(id)
            .then(() => setItems((prev) => prev.filter((item) => item.id !== id)))
            .catch((err: unknown) =>
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not delete'),
            );
        },
      },
    ]);
  };

  const clearAll = () => {
    Alert.alert('Clear history', 'Delete all of your scan history?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear all',
        style: 'destructive',
        onPress: () => {
          void deleteAllScanHistory()
            .then(() => {
              setItems([]);
              setTotal(0);
            })
            .catch((err: unknown) =>
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not clear'),
            );
        },
      },
    ]);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <CircleButton icon="chevron-back" onPress={() => router.back()} />
        <Text style={styles.title}>Scan history</Text>
        <View style={{ width: 44 }} />
      </View>
      <Text style={styles.sub}>
        Separate from Favorites. Only your account can see these scans.
      </Text>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : error ? (
        <View style={styles.empty}>
          <Text style={styles.meta}>{error}</Text>
          {!isAuthenticated ? (
            <PrimaryButton
              label="Sign in"
              onPress={() => router.push('/sign-in')}
              style={{ marginTop: 16 }}
            />
          ) : (
            <PrimaryButton label="Retry" onPress={refresh} style={{ marginTop: 16 }} />
          )}
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 40 }}
          ListHeaderComponent={
            items.length ? (
              <View style={styles.listHead}>
                <Text style={styles.meta}>{total} scan(s)</Text>
                <Pressable onPress={clearAll}>
                  <Text style={styles.clear}>Clear all</Text>
                </Pressable>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="scan-outline" size={36} color={colors.textSecondary} />
              <Text style={styles.meta}>No scans yet. Use the scanner to identify medicines.</Text>
              <PrimaryButton
                label="Open scanner"
                onPress={() => router.push('/scan')}
                style={{ marginTop: 16 }}
              />
            </View>
          }
          renderItem={({ item }) => {
            const tone = statusTone(item.status);
            return (
              <Pressable
                style={[styles.card, shadows.soft]}
                onPress={() => {
                  if (item.product?.id && item.product.available) {
                    router.push(`/product/${item.product.id}`);
                    return;
                  }
                  Alert.alert(
                    statusLabel(item.status),
                    item.product && !item.product.available
                      ? 'This product is no longer available in the catalog.'
                      : item.matchLabel || 'No linked product for this scan.',
                  );
                }}
              >
                <View style={styles.methodIconBox}>
                  <Ionicons name={methodIcon(item.method)} size={20} color={colors.accentDark} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.cardTopRow}>
                    <Text style={styles.name} numberOfLines={1}>
                      {item.product?.name ||
                        item.pendingMedicine?.nameHint ||
                        item.barcode ||
                        item.queryText ||
                        'Scan'}
                    </Text>
                    <View style={[styles.statusBadge, { backgroundColor: tone.bg }]}>
                      <Text style={[styles.statusBadgeText, { color: tone.fg }]}>
                        {statusLabel(item.status)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.meta}>
                    {item.method.toUpperCase()} Â· {new Date(item.createdAt).toLocaleString()}
                  </Text>
                  {item.matchLabel ? (
                    <Text style={styles.meta} numberOfLines={2}>
                      {item.matchLabel}
                    </Text>
                  ) : null}
                  {item.product && !item.product.available ? (
                    <Text style={styles.warn}>Original product unavailable</Text>
                  ) : null}
                </View>
                <Pressable onPress={() => removeOne(item.id)} hitSlop={12} style={styles.deleteBtn}>
                  <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
                </Pressable>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  sub: {
    paddingHorizontal: spacing.lg,
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: spacing.sm,
  },
  listHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  clear: { color: colors.primary, fontWeight: '600' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  methodIconBox: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  deleteBtn: {
    padding: 6,
  },
  name: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  meta: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  warn: { color: '#b45309', fontSize: 12, marginTop: 4 },
  empty: { alignItems: 'center', padding: spacing.xl, gap: 8 },
});
