import ProfileDetails from '@/components/ProfileDetails';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { router } from '@/navigation/router';
import { useApp } from '@/context/AppContext';
import {
  loadFamilyProfiles,
  createFamilyProfile,
  updateFamilyProfile,
  deactivateFamilyProfile,
  loadFamilyCaregivers,
  loadCaregiverAccess,
  loadCaregiverFamilyProfiles,
  requestCaregiverAccess,
  updateCaregiverAccess,
  type FamilyProfile,
  type FamilyCaregiverAccess,
} from '@/lib/api';
import { colors, spacing } from '@/theme';

const RELATIONSHIPS = ['spouse', 'parent', 'child', 'sibling', 'grandparent', 'other'] as const;

export default function FamilyScreen() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useApp();
  const [profiles, setProfiles] = useState<FamilyProfile[]>([]);
  const [caregivers, setCaregivers] = useState<FamilyCaregiverAccess[]>([]);
  const [myAccess, setMyAccess] = useState<FamilyCaregiverAccess[]>([]);
  const [sharedProfiles, setSharedProfiles] = useState<Array<{
    ownerId: string;
    ownerName: string;
    profiles: FamilyProfile[];
    access: {
      viewHealth: boolean;
      manageMedications: boolean;
      manageReminders: boolean;
      viewPrescriptions: boolean;
    };
  }>>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState<string>('other');
  const [email, setEmail] = useState('');
  const [busyId, setBusyId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [scopes, setScopes] = useState<Record<string, {
    viewHealth: boolean;
    manageMedications: boolean;
    manageReminders: boolean;
    viewPrescriptions: boolean;
  }>>({});

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [family, ownerAccess, caregiverAccess] = await Promise.all([
        loadFamilyProfiles(),
        loadFamilyCaregivers(),
        loadCaregiverAccess(),
      ]);
      setProfiles(family);
      setCaregivers(ownerAccess);
      setMyAccess(caregiverAccess);

      const approvedOwners = caregiverAccess.filter((item) => item.status === 'approved');
      const sharedResults = await Promise.all(
        approvedOwners.map(async (item) => {
          try {
            const result = await loadCaregiverFamilyProfiles(item.ownerId);
            return {
              ownerId: item.ownerId,
              ownerName: item.owner?.name || item.owner?.email || 'Hera customer',
              profiles: result.items,
              access: result.access,
            };
          } catch {
            return null;
          }
        }),
      );
      setSharedProfiles(
        sharedResults.filter((item): item is NonNullable<typeof item> => item !== null),
      );
      setScopes((previous) => {
        const next = { ...previous };
        ownerAccess.forEach((item) => {
          next[item.id] = {
            viewHealth: item.viewHealth,
            manageMedications: item.manageMedications,
            manageReminders: item.manageReminders,
            viewPrescriptions: item.viewPrescriptions,
          };
        });
        return next;
      });
    } catch (error) {
      Alert.alert('Family profiles', error instanceof Error ? error.message : 'Could not load family information.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const addProfile = async () => {
    if (!name.trim()) {
      Alert.alert('Name required', 'Enter the family member name.');
      return;
    }
    setBusyId('new-profile');
    try {
      await createFamilyProfile({ displayName: name.trim(), relationship });
      setName('');
      setRelationship('other');
      await refresh();
    } catch (error) {
      Alert.alert('Could not add profile', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusyId('');
    }
  };

  const editProfile = (item: FamilyProfile) => {
    setEditingId(item.id);
    setEditingName(item.displayName);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingName('');
  };

  const saveEdit = async (item: FamilyProfile) => {
    if (!editingName.trim()) {
      Alert.alert('Name required', 'Enter the family member name.');
      return;
    }

    setBusyId(item.id);
    try {
      await updateFamilyProfile(item.id, { displayName: editingName.trim() });
      cancelEdit();
      await refresh();
    } catch (error) {
      Alert.alert('Update failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusyId('');
    }
  };

  const removeProfile = (item: FamilyProfile) => {
    Alert.alert(
      'Deactivate profile?',
      `Deactivate ${item.displayName}? Their previous health history will be retained.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deactivate',
          style: 'destructive',
          onPress: async () => {
            try {
              await deactivateFamilyProfile(item.id);
              await refresh();
            } catch (error) {
              Alert.alert('Could not deactivate', error instanceof Error ? error.message : 'Please try again.');
            }
          },
        },
      ],
    );
  };

  const requestAccess = async () => {
    if (!email.trim()) {
      Alert.alert('Email required', 'Enter the Hera account email of the person you want to request access from.');
      return;
    }
    setBusyId('request');
    try {
      const result = await requestCaregiverAccess(email.trim());
      Alert.alert('Request sent', `Your access request was sent to ${result.ownerName || 'the account owner'}.`);
      setEmail('');
      await refresh();
    } catch (error) {
      Alert.alert('Request failed', error instanceof Error ? error.message : 'Please check the email and try again.');
    } finally {
      setBusyId('');
    }
  };

  const saveAccess = async (item: FamilyCaregiverAccess, status: 'approved' | 'rejected' | 'revoked') => {
    setBusyId(item.id);
    try {
      await updateCaregiverAccess(item.id, {
        status,
        ...(status === 'approved' ? scopes[item.id] : {}),
      });
      await refresh();
    } catch (error) {
      Alert.alert('Could not update access', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusyId('');
    }
  };

  const changeScope = (id: string, key: keyof NonNullable<typeof scopes[string]>, value: boolean) => {
    setScopes((current) => ({
      ...current,
      [id]: { ...(current[id] || {
        viewHealth: false, manageMedications: false, manageReminders: false, viewPrescriptions: false,
      }), [key]: value },
    }));
  };

  if (!isAuthenticated) {
    return (
      <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <ScreenHeader title="Family healthcare" />
        <Text style={styles.muted}>Please sign in to manage family healthcare profiles.</Text>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <ScreenHeader title="Family healthcare" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>Manage health profiles for your family and control who can help care for them.</Text>

        <View style={styles.card}>
          <Text style={styles.heading}>Family profiles</Text>
          {loading ? <ActivityIndicator color={colors.primary} /> : null}
          {profiles.map((item) => (
            <View key={item.id} style={styles.profileRow}>
              <View style={styles.profileInfo}>
                {editingId === item.id ? (
                  <TextInput
                    value={editingName}
                    onChangeText={setEditingName}
                    placeholder="Family member name"
                    placeholderTextColor="#8AA5A1"
                    style={styles.input}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={() => void saveEdit(item)}
                  />
                ) : (
                  <Text style={styles.name}>{item.displayName}{item.isSelf ? ' · You' : ''}</Text>
                )}
                <Text style={styles.muted}>{item.isSelf ? 'Personal profile' : item.relationship}</Text>
                <Text style={styles.counts}>
                  {item._count?.allergies ?? 0} allergies · {item._count?.medications ?? 0} medicines
                </Text>
                <ProfileDetails item={item} onSaved={refresh} />
              </View>
              {!item.isSelf ? (
                <View style={styles.actions}>
                  {editingId === item.id ? (
                    <>
                      <Pressable disabled={busyId === item.id} onPress={() => void saveEdit(item)}>
                        <Text style={styles.action}>{busyId === item.id ? 'Saving…' : 'Save'}</Text>
                      </Pressable>
                      <Pressable onPress={cancelEdit}>
                        <Text style={styles.danger}>Cancel</Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      <Pressable onPress={() => editProfile(item)}>
                        <Text style={styles.action}>Edit</Text>
                      </Pressable>
                      <Pressable onPress={() => removeProfile(item)}>
                        <Text style={styles.danger}>Remove</Text>
                      </Pressable>
                    </>
                  )}
                </View>
              ) : null}
            </View>
          ))}
          {!profiles.length && !loading ? <Text style={styles.muted}>No profiles found yet.</Text> : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>Add a family member</Text>
          <TextInput value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor="#8AA5A1" style={styles.input} />
          <Text style={styles.muted}>Relationship</Text>
          <View style={styles.chips}>
            {RELATIONSHIPS.map((value) => (
              <Pressable key={value} onPress={() => setRelationship(value)} style={[styles.chip, relationship === value && styles.chipSelected]}>
                <Text style={[styles.chipText, relationship === value && styles.chipTextSelected]}>{value}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable disabled={busyId === 'new-profile'} onPress={() => void addProfile()} style={styles.primaryButton}>
            <Text style={styles.primaryText}>{busyId === 'new-profile' ? 'Adding…' : 'Add profile'}</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>Caregiver access requests</Text>
          <Text style={styles.muted}>Request access to another Hera customer's family health information using their account email.</Text>
          <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Owner's Hera email" placeholderTextColor="#8AA5A1" style={styles.input} />
          <Pressable disabled={busyId === 'request'} onPress={() => void requestAccess()} style={styles.primaryButton}>
            <Text style={styles.primaryText}>{busyId === 'request' ? 'Sending…' : 'Request caregiver access'}</Text>
          </Pressable>
          {myAccess.map((item) => (
            <View key={item.id} style={styles.accessRow}>
              <Text style={styles.name}>{item.owner?.name || item.owner?.email || 'Hera customer'}</Text>
              <Text style={styles.muted}>Status: {item.status}</Text>
            </View>
          ))}

          {sharedProfiles.map((owner) => (
            <View key={owner.ownerId} style={styles.accessRow}>
              <Text style={styles.name}>Shared by {owner.ownerName}</Text>
              {owner.profiles.map((profile) => (
                <View key={profile.id} style={styles.caregiver}>
                  <Text style={styles.name}>{profile.displayName}</Text>
                  <Text style={styles.muted}>{profile.relationship}</Text>
                  <View style={styles.buttonRow}>
                    {owner.access.viewHealth ? (
                      <Pressable
                        style={styles.secondaryButton}
                        onPress={() => router.push(
                          `/medicine-safety?familyMemberId=${encodeURIComponent(profile.id)}&familyMemberName=${encodeURIComponent(profile.displayName)}&canViewHealth=1&canManageMedications=${owner.access.manageMedications ? '1' : '0'}&isCaregiver=1`
                        )}
                      >
                        <Text style={styles.secondaryText}>Medicine safety</Text>
                      </Pressable>
                    ) : null}
                    {owner.access.manageReminders ? (
                      <Pressable
                        style={styles.secondaryButton}
                        onPress={() => router.push(
                          `/reminders?familyMemberId=${encodeURIComponent(profile.id)}&familyMemberName=${encodeURIComponent(profile.displayName)}&canManageReminders=1&isCaregiver=1`
                        )}
                      >
                        <Text style={styles.secondaryText}>Reminders</Text>
                      </Pressable>
                    ) : null}
                    {owner.access.viewPrescriptions ? (
                      <Pressable
                        style={styles.secondaryButton}
                        onPress={() => router.push(
                          `/prescriptions?familyMemberId=${encodeURIComponent(profile.id)}&familyMemberName=${encodeURIComponent(profile.displayName)}&canViewPrescriptions=1&isCaregiver=1`
                        )}
                      >
                        <Text style={styles.secondaryText}>Prescriptions</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {!owner.access.viewHealth &&
                   !owner.access.manageReminders &&
                   !owner.access.viewPrescriptions ? (
                    <Text style={styles.muted}>No active permissions for this profile.</Text>
                  ) : null}
                </View>
              ))}
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>People requesting access to your family</Text>
          {caregivers.length === 0 ? <Text style={styles.muted}>No caregiver requests or active caregivers.</Text> : null}
          {caregivers.map((item) => {
            const scope = scopes[item.id] || {
              viewHealth: item.viewHealth,
              manageMedications: item.manageMedications,
              manageReminders: item.manageReminders,
              viewPrescriptions: item.viewPrescriptions,
            };
            return (
              <View key={item.id} style={styles.caregiver}>
                <Text style={styles.name}>{item.caregiver?.name || item.caregiver?.email || 'Caregiver'}</Text>
                <Text style={styles.muted}>Status: {item.status}</Text>
                {item.status === 'requested' ? (
                  <>
                    {([
                      ['viewHealth', 'View health profile'],
                      ['manageMedications', 'Manage medications'],
                      ['manageReminders', 'Manage reminders'],
                      ['viewPrescriptions', 'View prescriptions'],
                    ] as const).map(([key, label]) => (
                      <View key={key} style={styles.scopeRow}>
                        <Text style={styles.scopeText}>{label}</Text>
                        <Switch value={scope[key]} onValueChange={(value) => changeScope(item.id, key, value)} />
                      </View>
                    ))}
                    <View style={styles.buttonRow}>
                      <Pressable disabled={busyId === item.id} onPress={() => void saveAccess(item, 'approved')} style={styles.primaryButton}>
                        <Text style={styles.primaryText}>Approve selected</Text>
                      </Pressable>
                      <Pressable disabled={busyId === item.id} onPress={() => void saveAccess(item, 'rejected')} style={styles.secondaryButton}>
                        <Text style={styles.secondaryText}>Reject</Text>
                      </Pressable>
                    </View>
                  </>
                ) : item.status === 'approved' ? (
                  <Pressable disabled={busyId === item.id} onPress={() => void saveAccess(item, 'revoked')} style={styles.secondaryButton}>
                    <Text style={styles.danger}>Revoke access</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
        <Text style={styles.footnote}>Family members do not need separate accounts. Caregiver access is permission-based; prescription uploads and replacements remain owner-only.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 36, gap: 14 },
  intro: { color: '#52716D', fontSize: 14, lineHeight: 21 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 16, gap: 12, borderWidth: 1, borderColor: '#DCEFEB' },
  heading: { color: '#174B46', fontSize: 17, fontWeight: '800' },
  profileRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#EAF3F1', paddingTop: 12, gap: 8 },
  profileInfo: { flex: 1, gap: 3 },
  name: { color: '#204E49', fontSize: 14, fontWeight: '700' },
  muted: { color: '#718C87', fontSize: 12, lineHeight: 18 },
  counts: { color: '#6D8984', fontSize: 11 },
  actions: { flexDirection: 'row', gap: 12 },
  action: { color: colors.primary, fontWeight: '700', fontSize: 12 },
  danger: { color: '#C34F56', fontWeight: '700', fontSize: 12 },
  input: { backgroundColor: '#F5FBF9', borderWidth: 1, borderColor: '#D8EBE6', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, color: '#204E49' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { borderWidth: 1, borderColor: '#D6E9E4', borderRadius: 20, paddingHorizontal: 11, paddingVertical: 7 },
  chipSelected: { backgroundColor: '#DDF5EF', borderColor: colors.primary },
  chipText: { color: '#64817B', fontSize: 12, textTransform: 'capitalize' },
  chipTextSelected: { color: '#087E75', fontWeight: '700' },
  primaryButton: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 15, paddingVertical: 11, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  secondaryButton: { borderWidth: 1, borderColor: '#DCEBE7', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, alignItems: 'center' },
  secondaryText: { color: '#52716D', fontWeight: '700', fontSize: 12 },
  accessRow: { borderTopWidth: 1, borderTopColor: '#EAF3F1', paddingTop: 10, gap: 4 },
  caregiver: { borderTopWidth: 1, borderTopColor: '#EAF3F1', paddingTop: 12, gap: 8 },
  scopeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  scopeText: { color: '#52716D', fontSize: 13, flex: 1 },
  buttonRow: { flexDirection: 'row', gap: 8 },
  footnote: { color: '#78918C', fontSize: 11, lineHeight: 17, paddingHorizontal: 4 },
});
