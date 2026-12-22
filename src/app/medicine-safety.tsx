import { HeraAlert as Alert } from '@/context/HeraAlert';
import { router } from '@/navigation/router';
import React, { useCallback, useState } from 'react';
import { 
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View } from 'react-native';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '@/navigation/types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import {
  checkMedicineSafety,
  createCustomerAllergy,
  createCustomerMedication,
  deleteCustomerAllergy,
  deleteCustomerMedication,
  loadCustomerAllergies,
  loadCustomerMedications,
  type CustomerAllergyItem,
  type CustomerMedicationItem,
  type MedicineSafetyBundle,
} from '@/lib/api';
import { colors, radii, shadows, spacing } from '@/theme';

export default function MedicineSafetyScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'MedicineSafety'>>();
  const familyMemberId = route.params?.familyMemberId;
  const familyMemberName = route.params?.familyMemberName;
  const isCaregiver = route.params?.isCaregiver === true;
  const canViewHealth = !isCaregiver || route.params?.canViewHealth === true;
  const canManageMedications = !isCaregiver || route.params?.canManageMedications === true;
  const { isAuthenticated, signOut } = useApp();
  const [tab, setTab] = useState<'allergies' | 'medications' | 'check'>('allergies');
  const [allergies, setAllergies] = useState<CustomerAllergyItem[]>([]);
  const [legacyFreeText, setLegacyFreeText] = useState('');
  const [medications, setMedications] = useState<CustomerMedicationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [allergyName, setAllergyName] = useState('');
  const [allergyGeneric, setAllergyGeneric] = useState('');
  const [allergyReaction, setAllergyReaction] = useState('');
  const [medName, setMedName] = useState('');
  const [medGeneric, setMedGeneric] = useState('');
  const [selectedMedIds, setSelectedMedIds] = useState<string[]>([]);
  const [checkResult, setCheckResult] = useState<MedicineSafetyBundle | null>(null);

  const refresh = useCallback(() => {
    if (!isAuthenticated) return;
    if (!canViewHealth) {
      setAllergies([]);
      setLegacyFreeText('');
      setMedications([]);
      setCheckResult(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    Promise.all([loadCustomerAllergies(familyMemberId), loadCustomerMedications(familyMemberId)])
      .then(([allergyPayload, medPayload]) => {
        setAllergies(allergyPayload.items);
        setLegacyFreeText(allergyPayload.legacyFreeText || '');
        setMedications(medPayload.items);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not load safety profile');
      })
      .finally(() => setLoading(false));
  }, [isAuthenticated, canViewHealth, familyMemberId]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  if (!isAuthenticated) {
    return (
      <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <ScreenHeader title="Medicine safety" />
        <View style={styles.content}>
          <Text style={styles.meta}>Sign in to manage allergies and medications.</Text>
          <PrimaryButton label="Sign in" onPress={() => void signOut()} />
        </View>
      </View>
    );
  }

  if (isCaregiver && !canViewHealth) {
    return (
      <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <ScreenHeader title="Medicine safety" />
        <View style={styles.content}>
          <Text style={styles.section}>Access not available</Text>
          <Text style={styles.meta}>You do not have permission to view this family member's health information.</Text>
        </View>
      </View>
    );
  }

  const addAllergy = () => {
    if (!allergyName.trim()) {
      Alert.alert('Name required', 'Enter the medicine or allergen name.');
      return;
    }
    void createCustomerAllergy({
      enteredName: allergyName.trim(),
      genericName: allergyGeneric.trim() || undefined,
      reaction: allergyReaction.trim() || undefined,
    })
      .then(() => {
        setAllergyName('');
        setAllergyGeneric('');
        setAllergyReaction('');
        refresh();
      })
      .catch((err: unknown) =>
        Alert.alert('Could not save', err instanceof Error ? err.message : 'Try again'),
      );
  };

  const addMedication = () => {
    if (!medName.trim()) {
      Alert.alert('Name required', 'Enter the medicine name you take.');
      return;
    }
    void createCustomerMedication({
      enteredName: medName.trim(),
      genericName: medGeneric.trim() || undefined,
      remainingQuantity: 30,
      dailyUsage: 1,
      quantityUnit: 'tablets',
      lowStockThreshold: 3,
      familyMemberId,
    })
      .then(() => {
        setMedName('');
        setMedGeneric('');
        refresh();
      })
      .catch((err: unknown) =>
        Alert.alert('Could not save', err instanceof Error ? err.message : 'Try again'),
      );
  };

  const runCheck = () => {
    if (selectedMedIds.length < 2) {
      Alert.alert('Select medicines', 'Choose at least two medicines from your list.');
      return;
    }
    const selected = medications.filter((item) => selectedMedIds.includes(item.id));
    const [first, ...rest] = selected;
    void checkMedicineSafety({
      name: first.enteredName,
      genericName: first.genericName || undefined,
      medicineId: first.medicineId || undefined,
      medicationIds: rest.map((item) => item.id),
      familyMemberId,
    })
      .then((payload) => setCheckResult(payload))
      .catch((err: unknown) =>
        Alert.alert('Check failed', err instanceof Error ? err.message : 'Try again'),
      );
  };

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <ScreenHeader title={familyMemberName ? familyMemberName + "'s medicine safety" : 'Medicine safety'} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.disclaimer}>
          Safety checks use your saved allergies/medications and pharmacist-verified records only.
          Absence of a warning does not mean a medicine is safe.
        </Text>

        <View style={styles.tabs}>
          {(
            [
              ['allergies', 'Allergies'],
              ['medications', 'Medications'],
              ['check', 'Interaction check'],
            ] as const
          ).map(([id, label]) => (
            <Pressable
              key={id}
              onPress={() => setTab(id)}
              style={[styles.tab, tab === id && styles.tabOn]}
            >
              <Text style={[styles.tabText, tab === id && styles.tabTextOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {loading ? <Text style={styles.meta}>LoadingÃ¢â‚¬Â¦</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {tab === 'allergies' ? (
          <View style={[styles.card, shadows.soft]}>
            <Text style={styles.section}>Saved allergies</Text>
            {legacyFreeText ? (
              <Text style={styles.meta}>Legacy free-text (preserved): {legacyFreeText}</Text>
            ) : null}
            {allergies.map((item) => (
              <View key={item.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{item.enteredName}</Text>
                  <Text style={styles.meta}>
                    {item.genericName || 'No generic listed'} Ã‚Â· {item.matchStatus}
                    {item.reaction ? ` Ã‚Â· ${item.reaction}` : ''}
                  </Text>
                </View>
                {!isCaregiver ? (
                  <Pressable
                  onPress={() => {
                    Alert.alert('Remove allergy', item.enteredName, [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Remove',
                        style: 'destructive',
                        onPress: () =>
                          void deleteCustomerAllergy(item.id)
                            .then(refresh)
                            .catch((err: unknown) =>
                              Alert.alert(
                                'Could not remove',
                                err instanceof Error ? err.message : 'Try again',
                              ),
                            ),
                      },
                    ]);
                  }}
                >
                  <Text style={styles.link}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            {!allergies.length ? <Text style={styles.meta}>No structured allergies yet.</Text> : null}

            {!isCaregiver ? (
              <>
            <Text style={[styles.section, { marginTop: 16 }]}>Add allergy</Text>
            <TextInput
              style={styles.input}
              value={allergyName}
              onChangeText={setAllergyName}
              placeholder="Medicine or allergen name"
              placeholderTextColor={colors.textMuted}
            />
            <TextInput
              style={styles.input}
              value={allergyGeneric}
              onChangeText={setAllergyGeneric}
              placeholder="Active ingredient / generic (if known)"
              placeholderTextColor={colors.textMuted}
            />
            <TextInput
              style={styles.input}
              value={allergyReaction}
              onChangeText={setAllergyReaction}
              placeholder="Reaction (optional)"
              placeholderTextColor={colors.textMuted}
            />
            <PrimaryButton label="Save allergy" onPress={addAllergy} />
              </>
            ) : null}
          </View>
        ) : null}

        {tab === 'medications' ? (
          <View style={[styles.card, shadows.soft]}>
            <Text style={styles.section}>Current medications</Text>
            <Text style={styles.meta}>
              Used for interaction checks. Scanned medicines are not added automatically.
            </Text>
            {medications.map((item) => (
              <View key={item.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{item.enteredName}</Text>
                  <Text style={styles.meta}>
                    {item.genericName || 'No generic listed'} Ã‚Â· {item.matchStatus}
                  </Text>
                </View>
                {canManageMedications ? (
                <Pressable
                  onPress={() => {
                    void deleteCustomerMedication(item.id, familyMemberId)
                      .then(refresh)
                      .catch((err: unknown) =>
                        Alert.alert(
                          'Could not remove',
                          err instanceof Error ? err.message : 'Try again',
                        ),
                      );
                  }}
                >
                  <Text style={styles.link}>Remove</Text>
                </Pressable>
                ) : null}
              </View>
            ))}
            {!medications.length ? <Text style={styles.meta}>No medications saved.</Text> : null}

            {canManageMedications ? (
              <>
            <Text style={[styles.section, { marginTop: 16 }]}>Add medication</Text>
            <TextInput
              style={styles.input}
              value={medName}
              onChangeText={setMedName}
              placeholder="Medicine name"
              placeholderTextColor={colors.textMuted}
            />
            <TextInput
              style={styles.input}
              value={medGeneric}
              onChangeText={setMedGeneric}
              placeholder="Generic / ingredient (if known)"
              placeholderTextColor={colors.textMuted}
            />
            <PrimaryButton label="Save medication" onPress={addMedication} />
              </>
            ) : null}
          </View>
        ) : null}

        {tab === 'check' ? (
          <View style={[styles.card, shadows.soft]}>
            <Text style={styles.section}>Check selected medications</Text>
            <Text style={styles.meta}>
              Only pharmacist-verified interaction records are shown. Unknown does not mean safe.
            </Text>
            {medications.map((item) => {
              const on = selectedMedIds.includes(item.id);
              return (
                <Pressable
                  key={item.id}
                  style={[styles.selectRow, on && styles.selectOn]}
                  onPress={() =>
                    setSelectedMedIds((prev) =>
                      on ? prev.filter((id) => id !== item.id) : [...prev, item.id],
                    )
                  }
                >
                  <Text style={styles.name}>{item.enteredName}</Text>
                  <Text style={styles.meta}>{on ? 'Selected' : 'Tap to select'}</Text>
                </Pressable>
              );
            })}
            {!medications.length ? (
              <Text style={styles.meta}>Add medications first.</Text>
            ) : (
              <PrimaryButton label="Run interaction check" onPress={runCheck} style={{ marginTop: 12 }} />
            )}
            {checkResult ? (
              <View style={styles.resultBox}>
                <Text style={styles.section}>Allergy</Text>
                <Text style={styles.meta}>{checkResult.allergy.message}</Text>
                <Text style={[styles.section, { marginTop: 10 }]}>Interactions</Text>
                <Text style={styles.meta}>{checkResult.interactions.message}</Text>
                {checkResult.interactions.interactions.map((row, index) => (
                  <Text key={`${row.summary}-${index}`} style={styles.meta}>
                    [{row.severity}] {row.summary} Ã¢â‚¬â€ {row.nextStep}
                  </Text>
                ))}
                <Text style={[styles.meta, { marginTop: 10 }]}>{checkResult.disclaimer}</Text>
                {(checkResult.allergy.escalateToPharmacist ||
                  checkResult.interactions.escalateToPharmacist) && (
                  <PrimaryButton
                    label="Ask pharmacist"
                    variant="outline"
                    style={{ marginTop: 12 }}
                    onPress={() => router.push('/pharmacist-chat')}
                  />
                )}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 40, gap: 12 },
  disclaimer: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  tabs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  tab: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  tabOn: { backgroundColor: colors.accentDark, borderColor: colors.accentDark },
  tabText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  tabTextOn: { color: '#fff' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: 8,
  },
  section: { fontSize: 15, fontWeight: '700', color: colors.text },
  name: { fontSize: 15, fontWeight: '600', color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  error: { color: colors.danger, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  link: { color: colors.accentDark, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    backgroundColor: colors.background,
  },
  selectRow: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: 10,
    marginTop: 8,
  },
  selectOn: { borderColor: colors.accentDark, backgroundColor: '#ecfdf5' },
  resultBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
