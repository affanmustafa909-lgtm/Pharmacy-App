import Ionicons from 'react-native-vector-icons/Ionicons';
import { router } from '@/navigation/router';
import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
import type { RootStackParamList } from '@/navigation/types';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { useApp } from '@/context/AppContext';
import { loadAuthenticatedDataUri, loadPrescriptions, replacePrescriptionImage } from '@/lib/api';
import type { Prescription } from '@/types';
import { colors, radii, shadows, spacing } from '@/theme';

function statusLabel(status: string) {
  if (status === 'pending') return 'Pending review';
  if (status === 'needs_clearer_photo') return 'Clearer photo needed';
  if (status === 'approved') return 'Verified';
  if (status === 'rejected') return 'Rejected';
  if (status === 'dispensed') return 'Dispensed';
  return status;
}

function PrescriptionImage({
  path,
  familyMemberId,
}: {
  path: string;
  familyMemberId?: string;
}) {
  const [uri, setUri] = useState('');
  useEffect(() => {
    let cancelled = false;
    setUri('');
    if (!path) return;
    if (path.startsWith('http') && !path.includes('/prescriptions/')) {
      setUri(path);
      return;
    }
    void loadAuthenticatedDataUri(path, familyMemberId)
      .then((next) => {
        if (!cancelled) setUri(next);
      })
      .catch(() => {
        if (!cancelled) setUri('');
      });
    return () => {
      cancelled = true;
    };
  }, [path, familyMemberId]);
  if (!uri) return null;
  return <Image source={{ uri }} style={styles.image} />;
}

export default function PrescriptionsScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'Prescriptions'>>();
  const familyMemberId = route.params?.familyMemberId;
  const familyMemberName = route.params?.familyMemberName;
  const isCaregiver = route.params?.isCaregiver === true;
  const canViewPrescriptions =
    !isCaregiver || route.params?.canViewPrescriptions === true;
  const { setPrescriptionNumber } = useApp();
  const [items, setItems] = useState<Prescription[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const refresh = useCallback(() => {
    if (!canViewPrescriptions) {
      setItems([]);
      setStatus('ready');
      return;
    }

    setStatus('loading');
    setError('');
    void loadPrescriptions(familyMemberId)
      .then((next) => {
        setItems(next);
        setStatus('ready');

        if (!isCaregiver) {
          const verified = next.find((item) => item.status === 'approved');
          setPrescriptionNumber(verified?.number ?? null);
        }
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not load prescriptions');
      });
  }, [familyMemberId, canViewPrescriptions, isCaregiver, setPrescriptionNumber]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  if (isCaregiver && !canViewPrescriptions) {
    return (
      <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
        <ScreenHeader
          title={familyMemberName ? familyMemberName + ' prescriptions' : 'Prescription history'}
        />
        <View style={styles.content}>
          <Text style={styles.warn}>
            You do not have permission to view this family member's prescriptions.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader
        title={familyMemberName ? familyMemberName + ' prescriptions' : 'Prescription history'}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {!isCaregiver ? (
          <Pressable style={[styles.talkBtn, shadows.soft]} onPress={() => router.push('/pharmacist-chat')}>
            <Ionicons name="chatbubbles-outline" size={18} color={colors.accentDark} />
            <Text style={styles.talkText}>Talk to pharmacist</Text>
          </Pressable>
        ) : null}
        {status === 'loading' ? <Text style={styles.meta}>Loading…</Text> : null}
        {status === 'error' ? <Text style={styles.meta}>{error}</Text> : null}
        {status === 'ready' && items.length === 0 ? (
          <Text style={styles.meta}>No prescriptions yet. Scan or upload one from Scan.</Text>
        ) : null}
        {items.map((item) => (
          <View key={item.number} style={[styles.card, shadows.soft]}>
            <Text style={styles.kicker}>{item.number}</Text>
            <Text style={styles.title}>{item.medicineName || 'Awaiting verification'}</Text>
            <Text style={styles.meta}>
              {statusLabel(item.status)} · {item.storeName}
              {item.uploadType ? ` · ${item.uploadType.replaceAll('_', ' ')}` : ''}
            </Text>
            {item.detectedDetails?.name || item.detectedDetails?.strength ? (
              <Text style={styles.meta}>
                Detected:{' '}
                {[item.detectedDetails.name, item.detectedDetails.strength, item.detectedDetails.form, item.detectedDetails.packSize]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            ) : null}
            {item.imageUrl ? (
              <PrescriptionImage path={item.imageUrl} familyMemberId={familyMemberId} />
            ) : null}
            {item.imageReadable === false || item.status === 'needs_clearer_photo' ? (
              <Text style={styles.warn}>
                This photo is unreadable or invalid. Replace it on this same request.
              </Text>
            ) : null}
            <Text style={styles.section}>Scanned text</Text>
            <Text style={styles.body}>{item.scannedText || 'No scanned text for this photo'}</Text>
            <Text style={styles.section}>Pharmacist-verified items</Text>
            <Text style={styles.body}>
              {item.verifiedItems?.length
                ? item.verifiedItems
                    .map((entry) =>
                      [entry.name, entry.strength, entry.quantity || entry.approvedQty]
                        .filter(Boolean)
                        .join(' · '),
                    )
                    .join('\n')
                : 'Not verified yet'}
            </Text>
            {!isCaregiver &&
            (item.status === 'needs_clearer_photo' || item.imageReadable === false) ? (
              <Pressable
                style={styles.replaceBtn}
                disabled={busyId === item.number}
                onPress={() => {
                  void launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 }).then((result) => {
                    const asset = result.assets?.[0];
                    if (!asset?.uri) return;
                    setBusyId(item.number);
                    void replacePrescriptionImage(item.number, { imageUri: asset.uri })
                      .then(() => refresh())
                      .catch((err: unknown) =>
                        setError(err instanceof Error ? err.message : 'Could not replace image'),
                      )
                      .finally(() => setBusyId(''));
                  });
                }}
              >
                <Text style={styles.replaceText}>
                  {busyId === item.number ? 'Uploading…' : 'Replace photo'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, gap: 12, paddingBottom: 40 },
  talkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
  },
  talkText: { color: colors.accentDark, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg, gap: 6 },
  kicker: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  meta: { color: colors.textSecondary, fontSize: 13 },
  warn: { color: '#B42318', fontWeight: '600', fontSize: 13 },
  section: { marginTop: 8, fontWeight: '700', color: colors.text },
  body: { color: colors.textSecondary, lineHeight: 20 },
  image: { width: '100%', height: 180, borderRadius: radii.lg, marginTop: 8, backgroundColor: '#EEE' },
  replaceBtn: {
    marginTop: 8,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    paddingVertical: 11,
    alignItems: 'center',
  },
  replaceText: { color: colors.accentDark, fontWeight: '700' },
});
