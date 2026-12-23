import MedicationDetails from '@/components/MedicationDetails';
import { HeraAlert as Alert } from '@/context/HeraAlert';
import React, { useCallback, useEffect, useState } from 'react';
import { 
  ActivityIndicator, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  createCustomerMedication,
  deleteCustomerMedication,
  loadCustomerMedications,
  takeCustomerMedication,
  type CustomerMedicationItem,
} from '@/lib/api';
import { colors, radii, spacing, shadows } from '@/theme';

export default function MedicineCabinetScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<CustomerMedicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [generic, setGeneric] = useState('');
  const [quantity, setQuantity] = useState('30');
  const [usage, setUsage] = useState('1');
  const [unit, setUnit] = useState('tablets');
  const [threshold, setThreshold] = useState('3');

  const refresh = useCallback(async () => {
    try {
      setError('');
      const result = await loadCustomerMedications();
      setItems(result.items || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load medicines.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const addMedicine = async () => {
    const q = Number(quantity);
    const u = Number(usage);
    const t = Number(threshold);

    if (!name.trim()) {
      Alert.alert('Medicine name required');
      return;
    }
    if (!Number.isFinite(q) || q < 0 || !Number.isFinite(u) || u <= 0 ||
        !Number.isFinite(t) || t < 0 || !unit.trim()) {
      Alert.alert('Invalid details', 'Check quantity, daily usage, unit and refill threshold.');
      return;
    }

    setSaving(true);
    try {
      await createCustomerMedication({
        enteredName: name.trim(),
        genericName: generic.trim() || undefined,
        remainingQuantity: q,
        dailyUsage: u,
        quantityUnit: unit.trim(),
        lowStockThreshold: t,
      });
      setName('');
      setGeneric('');
      setQuantity('30');
      setUsage('1');
      setThreshold('3');
      await refresh();
      Alert.alert('Saved', 'Medicine added to your cabinet.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const markTaken = async (item: CustomerMedicationItem) => {
    if (item.remainingQuantity < item.dailyUsage) {
      Alert.alert('Not enough quantity', 'There is not enough medicine for one daily usage.');
      return;
    }
    setBusyId(item.id);
    try {
      await takeCustomerMedication(item.id);
      await refresh();
    } catch (e) {
      Alert.alert('Update failed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusyId('');
    }
  };

  const removeItem = (item: CustomerMedicationItem) => {
    Alert.alert('Remove medicine?', `Remove ${item.enteredName} from your cabinet?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive',
        onPress: async () => {
          setBusyId(item.id);
          try {
            await deleteCustomerMedication(item.id);
            await refresh();
          } catch (e) {
            Alert.alert('Remove failed', e instanceof Error ? e.message : 'Please try again.');
          } finally {
            setBusyId('');
          }
        },
      },
    ]);
  };

  const lowCount = items.filter((x) => x.lowStock).length;

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <ScreenHeader title="Medicine Cabinet" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>YOUR PERSONAL HEALTH</Text>
          <Text style={styles.heading}>Medicine Cabinet</Text>
          <Text style={styles.subtitle}>Track your medicine supply and know when it is time to refill.</Text>
          <View style={styles.stats}>
            <View><Text style={styles.statNumber}>{items.length}</Text><Text style={styles.statLabel}>Medicines</Text></View>
            <View style={styles.statDivider} />
            <View><Text style={[styles.statNumber, lowCount > 0 && { color: colors.warning }]}>{lowCount}</Text><Text style={styles.statLabel}>Low stock</Text></View>
          </View>
        </View>

        <View style={[styles.form, shadows.soft]}>
          <Text style={styles.sectionTitle}>ï¼‹ Add a medicine</Text>
          <Text style={styles.label}>Medicine name *</Text>
          <TextInput value={name} onChangeText={setName} placeholder="e.g. Paracetamol" placeholderTextColor={colors.textMuted} style={styles.input} />
          <Text style={styles.label}>Generic name (optional)</Text>
          <TextInput value={generic} onChangeText={setGeneric} placeholder="e.g. Acetaminophen" placeholderTextColor={colors.textMuted} style={styles.input} />
          <View style={styles.row}>
            <View style={styles.field}>
              <Text style={styles.label}>Quantity left</Text>
              <TextInput value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" style={styles.input} />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Daily usage</Text>
              <TextInput value={usage} onChangeText={setUsage} keyboardType="decimal-pad" style={styles.input} />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.field}>
              <Text style={styles.label}>Unit</Text>
              <TextInput value={unit} onChangeText={setUnit} style={styles.input} placeholder="tablets" />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Refill alert at</Text>
              <TextInput value={threshold} onChangeText={setThreshold} keyboardType="decimal-pad" style={styles.input} />
            </View>
          </View>
          <Pressable disabled={saving} onPress={() => void addMedicine()} style={[styles.addButton, saving && styles.disabled]}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.addText}>Add to cabinet</Text>}
          </Pressable>
        </View>

        <View style={styles.listHeading}>
          <Text style={styles.sectionTitle}>My medicines</Text>
          <Pressable onPress={() => { setLoading(true); void refresh(); }}>
            <Text style={styles.refresh}>Refresh</Text>
          </Pressable>
        </View>

        {loading ? <ActivityIndicator color={colors.primary} style={{ margin: 25 }} /> :
          error ? (
            <View style={styles.empty}>
              <Text style={styles.cardTitle}>Could not load medicines</Text>
              <Text style={styles.muted}>{error}</Text>
              <Pressable onPress={() => { setLoading(true); void refresh(); }}><Text style={styles.refresh}>Try again</Text></Pressable>
            </View>
          ) : items.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>ï¼‹</Text>
              <Text style={styles.cardTitle}>Your cabinet is empty</Text>
              <Text style={styles.muted}>Add your first medicine above to start tracking your supply.</Text>
            </View>
          ) : items.map((item) => {
            const days = Math.max(0, item.daysRemaining ?? Math.floor(item.remainingQuantity / item.dailyUsage));
            return (
              <View key={item.id} style={[styles.card, shadows.soft]}>
                <View style={styles.cardTop}>
                  <View style={styles.medicineIcon}><Text style={styles.plus}>âœš</Text></View>
                  <View style={styles.medicineInfo}>
                    <Text style={styles.cardTitle}>{item.enteredName}</Text>
                    {!!item.genericName && <Text style={styles.muted}>{item.genericName}</Text>}
                  </View>
                  <Text style={[styles.badge, item.lowStock && styles.lowBadge]}>{item.lowStock ? 'LOW STOCK' : 'IN STOCK'}</Text>
                </View>
                <View style={styles.quantityRow}>
                  <View>
                    <Text style={styles.quantity}>{item.remainingQuantity} <Text style={styles.unit}>{item.quantityUnit}</Text></Text>
                    <Text style={styles.muted}>Remaining</Text>
                  </View>
                  <View style={styles.daysBox}>
                    <Text style={[styles.days, item.lowStock && { color: colors.warning }]}>{days}</Text>
                    <Text style={styles.muted}>days left</Text>
                  </View>
                </View>
                {item.lowStock && <Text style={styles.warning}>Refill may be needed soon.</Text>}
                <MedicationDetails item={item} onSaved={refresh} />
                <View style={styles.actions}>
                  <Pressable disabled={busyId === item.id} onPress={() => void markTaken(item)} style={[styles.takeButton, busyId === item.id && styles.disabled]}>
                    <Text style={styles.takeText}>{busyId === item.id ? 'Updating...' : 'âœ“ Mark as taken'}</Text>
                  </Pressable>
                  <Pressable disabled={busyId === item.id} onPress={() => removeItem(item)} style={styles.removeButton}>
                    <Text style={styles.removeText}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 40, gap: spacing.lg },
  hero: { backgroundColor: '#E2F5F0', borderRadius: radii.xl, padding: spacing.xl },
  eyebrow: { color: colors.accentDark, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  heading: { color: colors.text, fontSize: 27, fontWeight: '800', marginTop: 7 },
  subtitle: { color: colors.textSecondary, fontSize: 14, lineHeight: 21, marginTop: 6 },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 24, marginTop: 20 },
  statNumber: { color: colors.primary, fontSize: 25, fontWeight: '800' },
  statLabel: { color: colors.textSecondary, fontSize: 12 },
  statDivider: { height: 34, width: 1, backgroundColor: colors.borderStrong, opacity: 0.35 },
  form: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, gap: 9 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginTop: 5 },
  input: { backgroundColor: '#F7FBFA', borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, paddingHorizontal: 13, paddingVertical: 11, color: colors.text, fontSize: 14 },
  row: { flexDirection: 'row', gap: 10 },
  field: { flex: 1, gap: 5 },
  addButton: { backgroundColor: colors.primary, borderRadius: radii.md, padding: 15, alignItems: 'center', marginTop: 8 },
  addText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  disabled: { opacity: 0.5 },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  refresh: { color: colors.primary, fontWeight: '800', fontSize: 13 },
  empty: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: 24, alignItems: 'center', gap: 8 },
  emptyIcon: { color: colors.primary, fontSize: 30 },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, gap: 13 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  medicineIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#E2F5F0', alignItems: 'center', justifyContent: 'center' },
  plus: { color: colors.primary, fontSize: 20, fontWeight: '900' },
  medicineInfo: { flex: 1 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 12, marginTop: 3 },
  badge: { color: colors.accentDark, backgroundColor: '#E2F5F0', overflow: 'hidden', borderRadius: 20, paddingHorizontal: 9, paddingVertical: 6, fontSize: 9, fontWeight: '900' },
  lowBadge: { color: '#A66A12', backgroundColor: '#FFF3DF' },
  quantityRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quantity: { color: colors.text, fontSize: 23, fontWeight: '800' },
  unit: { color: colors.textSecondary, fontSize: 13, fontWeight: '500' },
  daysBox: { alignItems: 'flex-end' },
  days: { color: colors.primary, fontSize: 25, fontWeight: '900' },
  warning: { color: '#A66A12', fontSize: 12, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 9 },
  takeButton: { flex: 1, backgroundColor: colors.primary, borderRadius: radii.md, padding: 12, alignItems: 'center' },
  takeText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  removeButton: { borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, paddingHorizontal: 15, justifyContent: 'center' },
  removeText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
});