import { HeraAlert as Alert } from '@/context/HeraAlert';
import { Haptics } from '@/lib/haptics';
import { router } from '@/navigation/router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { 
  ActivityIndicator,
  Dimensions,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { Camera, useCameraDevice, useCodeScanner } from 'react-native-vision-camera';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleButton } from '@/components/CircleButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ProductVisual } from '@/components/ProductVisual';
import {
  ScanActionGrid,
  ScanAiExtractionCard,
  ScanAvailabilityCard,
  ScanResultHero,
  ScanStepProgress,
} from '@/components/ScannerSections';
import { useApp } from '@/context/AppContext';
import { getLanguage, subscribeLanguage, t } from '@/i18n';
import {
  analyzeScannedImage,
  createCustomerMedication,
  getCustomerToken,
  loadAvailability,
  lookupProductByCode,
  scanBarcodeCode,
  submitMedicineInfoReport,
  submitPrescription,
  submitScannerAssistance,
  toProduct,
  type MedicineAlternative,
  type MedicineSafetyBundle,
  type ScanIdentifyResult,
} from '@/lib/api';
import { resolveApiCandidates } from '@/lib/apiConfig';
import { getIsOnline, probeConnectivity } from '@/lib/connectivity';
import { formatMoney } from '@/lib/format';
import {
  enqueueOfflineScan,
  lookupOfflineBarcode,
  makeClientId,
  offlineModeLabel,
  refreshOfflineIndex,
  syncOfflineQueue,
} from '@/lib/offlineScanner';
import {
  availabilityFromStoreRows,
  isBarcodeMiss,
  resolveScanCartProductId,
} from '@/lib/scanAvailability';
import { matchStatusLabel } from '@/lib/scanUi';
import { savePendingPhoto } from '@/lib/session';
import { colors, radii, shadows, spacing } from '@/theme';

type Phase = 'permission' | 'aim' | 'reading' | 'analyzed';
type UploadType = 'medicine_packaging' | 'prescription';
type AimMode = 'photo' | 'barcode';

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<Camera>(null);
  const [cameraPosition, setCameraPosition] = useState<'back' | 'front'>('back');
  const primaryDevice = useCameraDevice(cameraPosition);
  const fallbackBackDevice = useCameraDevice('back');
  const device = primaryDevice ?? fallbackBackDevice;
  const [, setLang] = useState(getLanguage());
  const [permission, setPermission] = useState<'loading' | 'granted' | 'denied'>('loading');
  const [phase, setPhase] = useState<Phase>('permission');
  const [aimMode, setAimMode] = useState<AimMode>('barcode');
  const [flash, setFlash] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendMsg, setSendMsg] = useState('');
  const [identifyLoading, setIdentifyLoading] = useState(false);
  const [identifyError, setIdentifyError] = useState('');
  const [identifyResult, setIdentifyResult] = useState<ScanIdentifyResult | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [medicineHint, setMedicineHint] = useState('');
  const [captureError, setCaptureError] = useState('');
  const [uploadType, setUploadType] = useState<UploadType>('prescription');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeLookingUp, setBarcodeLookingUp] = useState(false);
  const [lastLiveCode, setLastLiveCode] = useState('');
  const [scanFileName, setScanFileName] = useState('scan.jpg');
  const [scanMimeType, setScanMimeType] = useState('image/jpeg');
  const analyzeSeq = useRef(0);
  const lastCodeRef = useRef('');
  const lastCodeAtRef = useRef(0);
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;
  const scanLine = useSharedValue(0);

  const {
    selectedStoreId,
    setSelectedStoreId,
    setPrescriptionNumber,
    isAuthenticated,
    user,
    addToCart,
  } = useApp();
  const [offlineBanner, setOfflineBanner] = useState('');
  const [lastCatalogSync, setLastCatalogSync] = useState<string | null>(null);
  const scannedProduct = useMemo(() => {
    const raw =
      identifyResult?.exactMatch ||
      identifyResult?.identified?.product ||
      null;
    if (!raw || typeof raw !== 'object' || !('id' in raw)) return null;
    return toProduct(raw as Parameters<typeof toProduct>[0]);
  }, [identifyResult]);
  const exactAlts = identifyResult?.exactAlternatives ?? [];
  const relatedAlts = identifyResult?.relatedAlternatives ?? [];
  const possibleMatches = identifyResult?.possibleMatches ?? [];

  useEffect(() => {
    const unsub = subscribeLanguage(() => setLang(getLanguage()));
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    const status = Camera.getCameraPermissionStatus();
    if (status === 'granted') {
      setPermission('granted');
      setPhase((prev) => (prev === 'permission' ? 'aim' : prev));
      return;
    }
    // Any non-granted status shows the Allow-camera request UI.
    setPermission('denied');
  }, []);

  const resetScanSession = useCallback(() => {
    analyzeSeq.current += 1;
    lastCodeRef.current = '';
    lastCodeAtRef.current = 0;
    void savePendingPhoto(null);
    setCapturedUri(null);
    setSendMsg('');
    setIdentifyResult(null);
    setIdentifyError('');
    setOcrText('');
    setMedicineHint('');
    setCaptureError('');
    setLastLiveCode('');
    setBarcodeInput('');
    setIdentifyLoading(false);
    setPhase(permission === 'granted' ? 'aim' : 'permission');
  }, [permission]);

  useEffect(() => {
    // Clear any temporary scan report whenever auth state or user account changes (e.g. logout/login).
    resetScanSession();
  }, [isAuthenticated, user?.id, resetScanSession]);

  useFocusEffect(
    useCallback(() => {
      void savePendingPhoto(null);
      const base = resolveApiCandidates()[0];
      if (base) {
        void probeConnectivity(base).then(async (online) => {
          if (!online) return;
          const synced = await refreshOfflineIndex(base);
          if (synced?.downloadedAt) setLastCatalogSync(synced.downloadedAt);
          if (isAuthenticated && user?.id) {
            const token = await getCustomerToken();
            if (token) {
              await syncOfflineQueue({ customerId: user.id, token });
            }
          }
        });
      }
      return () => {
        if (phaseRef.current === 'analyzed') {
          resetScanSession();
        }
      };
    }, [isAuthenticated, user?.id, resetScanSession]),
  );

  const requestPermission = async () => {
    const status = await Camera.requestCameraPermission();
    if (status === 'granted') {
      setPermission('granted');
      setPhase('aim');
      return;
    }
    setPermission('denied');
  };

  useEffect(() => {
    scanLine.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  }, [scanLine]);

  const lineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanLine.value * 220 - 110 }],
  }));

  const startAnalysis = (uri?: string | null, mimeType?: string, fileName?: string) => {
    if (!uri) {
      setCaptureError('Capture or upload a photo so Hera can extract medicine text.');
      setPhase('aim');
      return;
    }

    const seq = ++analyzeSeq.current;
    setCapturedUri(uri);
    setScanFileName(fileName || 'scan.jpg');
    setScanMimeType(mimeType || 'image/jpeg');
    setCaptureError('');
    setIdentifyResult(null);
    setIdentifyError('');
    setOcrText('');
    setMedicineHint('');
    setIdentifyLoading(true);
    setPhase('reading');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    void analyzeScannedImage({
      imageUri: uri,
      mimeType,
      fileName,
      storeId: selectedStoreId || undefined,
    })
      .then((payload) => {
        if (seq !== analyzeSeq.current) return;
        setOcrText(payload.ocr.text);
        setMedicineHint(payload.ocr.medicineHint || '');
        setIdentifyResult(payload);
        setPhase('analyzed');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      })
      .catch((error: unknown) => {
        if (seq !== analyzeSeq.current) return;
        setIdentifyError(error instanceof Error ? error.message : 'Could not read this image');
        setIdentifyResult(null);
        setOcrText('');
        setMedicineHint('');
        setPhase('analyzed');
      })
      .finally(() => {
        if (seq === analyzeSeq.current) setIdentifyLoading(false);
      });
  };

  const applyBarcodeResult = (code: string, result: ScanIdentifyResult) => {
    setLastLiveCode(code);
    setBarcodeInput(code);
    setIdentifyResult(result);
    setOcrText(result.ocrText || '');
    setMedicineHint(result.extractedFields?.name || result.matchLabel || '');
    setIdentifyError('');
    setCaptureError('');
    setCapturedUri(null);
    setPhase('analyzed');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const applyOfflineBarcode = async (code: string) => {
    const offline = await lookupOfflineBarcode(code);
    setLastCatalogSync(offline.lastSyncedAt);
    setOfflineBanner(t(offlineModeLabel(offline.mode)));
    const clientId = makeClientId('offline');
    const result: ScanIdentifyResult = {
      identified: offline.item
        ? {
            product: {
              id: offline.item.productId || `offline:${offline.item.barcode}`,
              storeId: offline.item.storeId || '',
              storeName: '',
              name: offline.item.name,
              brand: offline.item.brand,
              genericName: offline.item.genericName,
              strength: offline.item.strength,
              price: 0,
              unitLabel: offline.item.unitLabel,
              description: '',
              category: '',
              imageUrl: '',
              inStock: false,
              outOfStock: true,
              rxRequired: false,
              medicineId: offline.item.medicineId,
              barcode: offline.item.barcode,
            } as never,
            formulaVerified: false,
            formula: offline.item.genericName,
            strength: offline.item.strength,
            dosageForm: offline.item.dosageForm,
          }
        : null,
      alternatives: [],
      exactAlternatives: [],
      relatedAlternatives: [],
      formulaVerified: false,
      message: offline.matchLabel,
      safetyNote: offline.disclaimer,
      queryUsed: code,
      matchStatus: offline.matchStatus,
      matchLabel: offline.matchLabel,
      exactMatch: null,
      possibleMatches: [],
      extractedFields: {
        name: offline.item?.name || '',
        brand: offline.item?.brand || '',
        genericName: offline.item?.genericName || '',
        strength: offline.item?.strength || '',
        dosageForm: offline.item?.dosageForm || '',
        manufacturer: '',
        packSize: offline.item?.unitLabel || '',
      },
      pendingMedicine: null,
      availability: null,
      verificationStatus: offline.item?.verificationStatus || 'unverified',
      safety: null,
    };
    applyBarcodeResult(code, result);
    if (isAuthenticated && user?.id) {
      await enqueueOfflineScan(user.id, {
        clientId,
        method: 'barcode',
        status: offline.matchStatus,
        barcode: code,
        queryText: code,
        matchLabel: offline.matchLabel,
        productId: offline.item?.productId,
        medicineId: offline.item?.medicineId,
        storeId: selectedStoreId || offline.item?.storeId,
        createdAt: new Date().toISOString(),
        meta: { offlineMode: offline.mode, stockPriceCurrent: false },
      });
    }
  };

  const runBarcodeLookup = async (rawCode?: string) => {
    const code = (rawCode ?? barcodeInput).trim();
    if (!code || barcodeLookingUp) return;
    // Debounce identical codes (live scanner + manual).
    const now = Date.now();
    if (code === lastCodeRef.current && now - lastCodeAtRef.current < 4000 && phase === 'analyzed') {
      return;
    }
    lastCodeRef.current = code;
    lastCodeAtRef.current = now;
    setBarcodeLookingUp(true);
    setCaptureError('');
    setIdentifyLoading(true);
    setOfflineBanner('');
    try {
      const base = resolveApiCandidates()[0];
      const online = base ? await probeConnectivity(base) : getIsOnline();
      if (!online) {
        await applyOfflineBarcode(code);
        return;
      }
      let result = await scanBarcodeCode(code, selectedStoreId || undefined);
      // Store-scoped miss can hide medicines sold at other Hera stores. Retry
      // globally, then enrich availability for the selected pharmacy.
      if (isBarcodeMiss(result) && selectedStoreId) {
        const global = await scanBarcodeCode(code);
        if (global.exactMatch) {
          result = global;
          try {
            const productId = String(
              (global.exactMatch as { id?: string }).id ||
                (global.identified?.product as { id?: string } | undefined)?.id ||
                '',
            );
            if (productId) {
              const avail = await loadAvailability(productId);
              result = {
                ...result,
                availability: availabilityFromStoreRows(avail.stores, selectedStoreId),
              };
            }
          } catch {
            /* keep global match without selected-store enrichment */
          }
        }
      } else if (result.exactMatch && selectedStoreId) {
        const selected = result.availability?.selectedStore;
        if (!selected || selected.storeId !== selectedStoreId) {
          try {
            const productId = String((result.exactMatch as { id?: string }).id || '');
            if (productId) {
              const avail = await loadAvailability(productId);
              result = {
                ...result,
                availability: availabilityFromStoreRows(avail.stores, selectedStoreId),
              };
            }
          } catch {
            /* keep original availability */
          }
        }
      }
      setOfflineBanner(t('scan.onlineVerified'));
      applyBarcodeResult(code, result);
      void refreshOfflineIndex(selectedStoreId || undefined, getCustomerToken()).catch(() => undefined);
      if (isAuthenticated && user?.id) {
        const token = getCustomerToken();
        if (token) {
          void syncOfflineQueue({ customerId: user.id, token }).catch(() => undefined);
        }
      }
    } catch (error: unknown) {
      // Transport failure â†’ honest offline path (never invent a match).
      try {
        await applyOfflineBarcode(code);
      } catch {
        try {
          const product = await lookupProductByCode(code, selectedStoreId || undefined);
          router.push(`/product/${product.id}`);
        } catch {
          setIdentifyResult(null);
          setIdentifyError(error instanceof Error ? error.message : 'No medicine matched this code');
          setCaptureError(error instanceof Error ? error.message : 'No medicine matched this code');
          setPhase('analyzed');
        }
      }
    } finally {
      setBarcodeLookingUp(false);
      setIdentifyLoading(false);
    }
  };

  const codeScanner = useCodeScanner({
    codeTypes: ['ean-13', 'ean-8', 'upc-a', 'upc-e', 'qr'],
    onCodeScanned: (codes) => {
      if (phase !== 'aim' || aimMode !== 'barcode' || barcodeLookingUp) return;
      const value = codes[0]?.value?.trim();
      if (!value) return;
      const now = Date.now();
      if (value === lastCodeRef.current && now - lastCodeAtRef.current < 4000) return;
      void runBarcodeLookup(value);
    },
  });

  const renderAlt = (item: MedicineAlternative, index: number) => {
    const product = toProduct(item, index);
    return (
      <Pressable
        key={item.id}
        onPress={() => router.push(`/product/${item.id}`)}
        style={[styles.productRow, shadows.soft]}
      >
        <ProductVisual product={product} compact style={styles.thumb} />
        <View style={{ flex: 1 }}>
          <Text style={styles.productName}>{item.name}</Text>
          <Text style={styles.productMeta}>
            {[item.brand, item.genericName, item.strength, item.unitLabel].filter(Boolean).join(' Â· ')}
          </Text>
          <Text style={styles.productMeta}>
            {item.inStock ? `In stock${item.stock != null ? ` Â· ${item.stock}` : ''}` : 'Out of stock'}
          </Text>
          <Text style={styles.productPrice}>{formatMoney(item.price)}</Text>
          {item.matchLabel ? <Text style={styles.matchHint}>{item.matchLabel}</Text> : null}
        </View>
        <View style={styles.match}>
          <Text style={styles.matchText}>{item.matchTier === 'exact' ? 'Exact' : 'Related'}</Text>
        </View>
      </Pressable>
    );
  };

  const takePhoto = async () => {
    if (capturing) return;
    try {
      setCapturing(true);
      setCaptureError('');
      const base = resolveApiCandidates()[0];
      const online = base ? await probeConnectivity(base) : getIsOnline();
      if (!online) {
        setCaptureError(t('scan.ocrRequiresNetwork'));
        setOfflineBanner(t('scan.ocrRequiresNetwork'));
        return;
      }
      if (!cameraRef.current || !device || phase !== 'aim') {
        setCaptureError('Camera is unavailable. Upload a photo from your gallery instead.');
        return;
      }
      // Prefer torch off during capture when flash is handled separately â€” avoid dual flash conflicts.
      const photo = await cameraRef.current.takePhoto({
        flash: flash ? 'on' : 'off',
        enableShutterSound: false,
      });
      const path = photo?.path
        ? photo.path.startsWith('file://') || photo.path.startsWith('content://')
          ? photo.path
          : `file://${photo.path}`
        : null;
      if (!path) {
        setCaptureError('Camera did not return an image. Try gallery upload instead.');
        return;
      }
      startAnalysis(path, 'image/jpeg', 'camera-scan.jpg');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : '';
      setCaptureError(
        message
          ? `Could not capture a photo (${message}). Try gallery upload.`
          : 'Could not capture a photo. Check camera permission and try again.',
      );
    } finally {
      setCapturing(false);
    }
  };

  const pickFromGallery = async () => {
    const base = resolveApiCandidates()[0];
    const online = base ? await probeConnectivity(base) : getIsOnline();
    if (!online) {
      setCaptureError(t('scan.ocrRequiresNetwork'));
      setOfflineBanner(t('scan.ocrRequiresNetwork'));
      return;
    }
    const result = await launchImageLibrary({
      mediaType: 'photo',
      quality: 0.8,
      selectionLimit: 1,
    });
    if (result.didCancel) return;
    const asset = result.assets?.[0];
    if (!asset?.uri) {
      setCaptureError('Could not read the selected image.');
      return;
    }
    startAnalysis(asset.uri, asset.type || 'image/jpeg', asset.fileName || 'gallery-scan.jpg');
  };

  if (permission === 'loading') {
    return <View style={styles.screen} />;
  }

  if (permission !== 'granted') {
    return (
      <View style={[styles.screen, styles.centered, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <CircleButton icon="chevron-back" onPress={() => router.back()} />
          <Text style={styles.brand}>Hera</Text>
          <View style={{ width: 44 }} />
        </View>
        <View style={styles.permissionBox}>
          <Ionicons name="camera-outline" size={42} color={colors.text} />
          <Text style={styles.permissionTitle}>Camera access needed</Text>
          <Text style={styles.permissionBody}>
            Hera uses your camera to scan prescriptions and recommend medicines.
          </Text>
          <PrimaryButton label="Enable Camera" onPress={requestPermission} />
          <PrimaryButton
            label="Open Settings"
            variant="outline"
            onPress={() => void Linking.openSettings()}
            style={{ marginTop: 12 }}
          />
          <PrimaryButton
            label="Upload from Gallery"
            variant="outline"
            onPress={pickFromGallery}
            style={{ marginTop: 12 }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {/* Live camera only while aiming â€” keep inactive during OCR to avoid Android camera crashes. */}
      {phase === 'aim' && device ? (
        <Camera
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={phase === 'aim' && permission === 'granted'}
          photo={aimMode === 'photo'}
          codeScanner={aimMode === 'barcode' ? codeScanner : undefined}
          torch={cameraPosition === 'back' && flash ? 'on' : 'off'}
          enableZoomGesture={true}
          onError={(err) => setCaptureError(err.message || 'Camera preview error')}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.darkBg, styles.centered]}>
          {phase === 'aim' && !device ? (
            <Text style={[styles.status, { paddingHorizontal: 24 }]}>
              Camera hardware unavailable. Upload a photo or enter a barcode manually.
            </Text>
          ) : null}
        </View>
      )}

      {/* Dim overlay */}
      <View style={[StyleSheet.absoluteFill, styles.dim]} pointerEvents="none" />

      {phase === 'analyzed' ? (
        <View style={[styles.overlay, { paddingTop: insets.top }]}>
          <View style={styles.header}>
            <CircleButton
              icon="chevron-back"
              backgroundColor="rgba(255,255,255,0.92)"
              onPress={() => router.back()}
            />
            <Text style={[styles.brand, styles.brandLight]}>Scan Result</Text>
            <CircleButton
              icon="close"
              backgroundColor="rgba(255,255,255,0.92)"
              onPress={resetScanSession}
            />
          </View>

          <Animated.View entering={FadeInDown.duration(320)} style={styles.sheet}>
            <View style={styles.handle} />
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={[
                styles.sheetScrollContent,
                { paddingBottom: Math.max(insets.bottom, 36) },
              ]}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
            >
              <ScanResultHero
                capturedUri={capturedUri}
                identifyError={identifyError}
                identifyResult={identifyResult}
                scannedProduct={scannedProduct}
                offlineBanner={offlineBanner}
                lastCatalogSync={lastCatalogSync}
                syncText={t('scan.lastSynced')}
                staleText={t('scan.staleStockWarning')}
              />

              <ScanAvailabilityCard
                scannedProduct={scannedProduct}
                identifyResult={identifyResult}
                identifyLoading={identifyLoading}
                identifyError={identifyError}
                onOpenProduct={(productId) => router.push(`/product/${productId}`)}
                onAddToCart={(product) => {
                  const cartId = resolveScanCartProductId(identifyResult, product.id);
                  addToCart(cartId, 1);
                  Alert.alert('Added to cart', `${product.name} added for your selected pharmacy.`);
                }}
                onShopAtStore={(store) => {
                  setSelectedStoreId(store.storeId);
                  addToCart(store.productId, 1);
                  Alert.alert(
                    'Store updated',
                    `Shopping at ${store.storeName}. ${scannedProduct?.name || 'Medicine'} added to cart.`,
                  );
                }}
              />

              <ScanAiExtractionCard
                identifyResult={identifyResult}
                ocrText={ocrText}
                medicineHint={medicineHint}
              />

              {identifyResult?.safety ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>Safety & interactions</Text>
                  {(() => {
                    const safety = identifyResult.safety as MedicineSafetyBundle;
                    const allergyTone =
                      safety.allergy.status === 'known_match'
                        ? styles.safetySerious
                        : safety.allergy.status === 'possible_match' ||
                            safety.allergy.status === 'insufficient_ingredient_info'
                          ? styles.safetyCaution
                          : styles.safetyInfo;
                    const interactionTone =
                      safety.interactions.status === 'found' &&
                      safety.interactions.interactions.some((row) =>
                        ['major', 'contraindicated'].includes(row.severity),
                      )
                        ? styles.safetySerious
                        : safety.interactions.status === 'found' ||
                            safety.interactions.status === 'insufficient_ingredient_info' ||
                            safety.interactions.status === 'unavailable'
                          ? styles.safetyCaution
                          : styles.safetyInfo;
                    return (
                      <View style={styles.safetyBlock}>
                        <View style={[styles.safetyCard, allergyTone]}>
                          <Text style={styles.safetyTitle}>Allergy check</Text>
                          <Text style={styles.safetyBody}>{safety.allergy.message}</Text>
                        </View>
                        <View style={[styles.safetyCard, interactionTone]}>
                          <Text style={styles.safetyTitle}>Drug interactions</Text>
                          <Text style={styles.safetyBody}>{safety.interactions.message}</Text>
                          {safety.interactions.interactions.slice(0, 2).map((row, index) => (
                            <Text key={`${row.summary}-${index}`} style={styles.safetyBody}>
                              [{row.severity}] {row.summary}
                            </Text>
                          ))}
                        </View>
                        {safety.monograph?.message ? (
                          <View style={[styles.safetyCard, styles.safetyInfo]}>
                            <Text style={styles.safetyTitle}>Medicine information</Text>
                            <Text style={styles.safetyBody}>{safety.monograph.message}</Text>
                            {safety.monograph.monograph &&
                            typeof safety.monograph.monograph === 'object' &&
                            'sourceName' in safety.monograph.monograph ? (
                              <Text style={styles.safetyBody}>
                                Source:{' '}
                                {String(
                                  (safety.monograph.monograph as { sourceName?: string }).sourceName ||
                                    'â€”',
                                )}
                                {(safety.monograph.monograph as { lastVerifiedAt?: string | null })
                                  .lastVerifiedAt
                                  ? ` Â· Verified ${String(
                                      (safety.monograph.monograph as { lastVerifiedAt?: string | null })
                                        .lastVerifiedAt,
                                    )}`
                                  : ''}
                              </Text>
                            ) : null}
                          </View>
                        ) : null}
                        <Text style={styles.safetyNote}>{safety.disclaimer}</Text>
                        {(safety.allergy.escalateToPharmacist ||
                          safety.interactions.escalateToPharmacist) && (
                          <PrimaryButton
                            label="Ask pharmacist about safety"
                            variant="outline"
                            onPress={() => {
                              if (!isAuthenticated) {
                                Alert.alert('Sign in required', 'Sign in to request pharmacist help.');
                                return;
                              }
                              void submitScannerAssistance({
                                question: `Safety concern for: ${
                                  identifyResult?.matchLabel || medicineHint || 'scanned medicine'
                                }`,
                                storeId: selectedStoreId || undefined,
                                productId: scannedProduct?.id,
                                pendingMedicineId: identifyResult?.pendingMedicine?.id,
                                context: `Allergy: ${safety.allergy.status}. Interactions: ${safety.interactions.status}.`,
                              })
                                .then(() => {
                                  Alert.alert('Sent', 'Pharmacist assistance request submitted.');
                                  router.push('/pharmacist-chat');
                                })
                                .catch((err: unknown) =>
                                  Alert.alert(
                                    'Could not send',
                                    err instanceof Error ? err.message : 'Try again later',
                                  ),
                                );
                            }}
                          />
                        )}
                        {scannedProduct && isAuthenticated ? (
                          <PrimaryButton
                            label="Add to my medication list"
                            variant="outline"
                            onPress={() => {
                              void createCustomerMedication({
                                enteredName: scannedProduct.name,
                                genericName: scannedProduct.genericName || undefined,
                                medicineId:
                                  'medicineId' in scannedProduct
                                    ? (scannedProduct as { medicineId?: string }).medicineId
                                    : undefined,
                                productId: scannedProduct.id,
      remainingQuantity: 30,
      dailyUsage: 1,
      quantityUnit: 'tablets',
      lowStockThreshold: 3,
                              })
                                .then(() => Alert.alert('Saved', 'Added to your medication list.'))
                                .catch((err: unknown) =>
                                  Alert.alert(
                                    'Could not save',
                                    err instanceof Error ? err.message : 'Try again',
                                  ),
                                );
                            }}
                          />
                        ) : null}
                        <PrimaryButton
                          label="Manage allergies & medications"
                          variant="outline"
                          onPress={() => router.push('/medicine-safety')}
                        />
                      </View>
                    );
                  })()}
                </View>
              ) : null}

              {possibleMatches.length > 0 ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>
                    Possible matches (confirm before ordering)
                  </Text>
                  <Text style={styles.safetyNote}>
                    These are candidate matches â€” not automatically confirmed.
                  </Text>
                  {possibleMatches.slice(0, 5).map((item, index) => {
                    const product = toProduct(item.product as Parameters<typeof toProduct>[0], index);
                    return (
                      <Pressable
                        key={`${product.id}-${index}`}
                        onPress={() => router.push(`/product/${product.id}`)}
                        style={[styles.productRow, shadows.soft]}
                      >
                        <ProductVisual product={product} compact style={styles.thumb} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.productName}>{product.name}</Text>
                          <Text style={styles.productMeta}>{item.matchLabel}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {(exactAlts.length > 0 || relatedAlts.length > 0) ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>Related alternatives</Text>
                  <Text style={styles.safetyNote}>
                    {identifyResult?.safetyNote ||
                      'Confirm any substitution with a pharmacist. Related listings are not exact substitutes.'}
                  </Text>
                  {exactAlts.length > 0 ? (
                    <Text style={styles.sectionHint}>Exact strength & form</Text>
                  ) : null}
                  {exactAlts.map((item, index) => renderAlt(item, index))}
                  {relatedAlts.length > 0 ? (
                    <Text style={[styles.sectionHint, { marginTop: 8 }]}>
                      Related (strength or form differs)
                    </Text>
                  ) : null}
                  {relatedAlts.map((item, index) => renderAlt(item, index + exactAlts.length))}
                </View>
              ) : null}

              {capturedUri && ocrText && !identifyError ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>Pharmacist prescription review</Text>
                  {!selectedStoreId ? (
                    <Text style={styles.errorText}>
                      Choose a pharmacy (Shop Here) before sending this scan to a pharmacist.
                    </Text>
                  ) : (
                    <Text style={styles.productMeta}>
                      Send this captured photo and extracted text to your selected pharmacy for review.
                    </Text>
                  )}
                  {sendMsg ? (
                    <Text style={[styles.productMeta, { color: colors.accentDark, fontWeight: '700', marginTop: 6 }]}>
                      {sendMsg}
                    </Text>
                  ) : null}
                  <PrimaryButton
                    label={sending ? 'Sendingâ€¦' : 'Send to pharmacist'}
                    loading={sending}
                    disabled={!selectedStoreId || sending}
                    onPress={() => {
                      if (!capturedUri || !selectedStoreId || sending || !ocrText) {
                        if (!selectedStoreId) {
                          setSendMsg('Choose a pharmacy before sending to a pharmacist.');
                        }
                        return;
                      }
                      setSending(true);
                      setSendMsg('');
                      void submitPrescription({
                        storeId: selectedStoreId,
                        uploadType,
                        imageUri: capturedUri,
                        fileName: scanFileName,
                        mimeType: scanMimeType,
                        scannedText: ocrText,
                        medicineName:
                          identifyResult?.identified?.product.name ||
                          medicineHint ||
                          identifyResult?.queryUsed ||
                          undefined,
                        linkedProductId: identifyResult?.identified?.product.id,
                        detectedDetails: {
                          name:
                            identifyResult?.identified?.product.name ||
                            medicineHint ||
                            undefined,
                          strength: identifyResult?.identified?.strength || undefined,
                          form: identifyResult?.identified?.dosageForm || undefined,
                        },
                        customerNote: 'Uploaded from Hera scan',
                      })
                        .then((prescription) => {
                          setPrescriptionNumber(null);
                          void savePendingPhoto(null);
                          setSendMsg(`${prescription.number} sent for pharmacist review.`);
                        })
                        .catch(async (error: unknown) => {
                          const message =
                            error instanceof Error ? error.message : 'Could not send prescription';
                          if (/sign in|auth/i.test(message) && capturedUri) {
                            await savePendingPhoto({
                              imageUri: capturedUri,
                              fileName: scanFileName,
                              mimeType: scanMimeType,
                              uploadType,
                              medicineName:
                                identifyResult?.identified?.product.name || medicineHint || undefined,
                              scannedText: ocrText,
                              storeId: selectedStoreId,
                              phase: 'analyzed',
                            });
                          }
                          setSendMsg(message);
                        })
                        .finally(() => setSending(false));
                    }}
                    style={{ marginTop: 10 }}
                  />
                </View>
              ) : null}

              <ScanActionGrid
                hasProduct={Boolean(scannedProduct)}
                askPharmacistLabel={t('scan.askPharmacist')}
                scanHistoryLabel={t('scan.scanHistory')}
                onScanAgain={resetScanSession}
                onViewMedicine={() => {
                  if (scannedProduct) router.push(`/product/${scannedProduct.id}`);
                }}
                onAskPharmacist={() => {
                  if (!isAuthenticated) {
                    Alert.alert('Sign in required', 'Sign in to request pharmacist help for this scan.');
                    return;
                  }
                  Alert.alert(
                    'Pharmacist assistance',
                    'Send this scan context to your pharmacist chat?',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Send',
                        onPress: () => {
                          void submitScannerAssistance({
                            question: `Help with scan: ${
                              identifyResult?.matchLabel || medicineHint || 'unidentified medicine'
                            }`,
                            storeId: selectedStoreId || undefined,
                            productId: scannedProduct?.id,
                            pendingMedicineId: identifyResult?.pendingMedicine?.id,
                            context: ocrText || identifyResult?.matchLabel || undefined,
                          })
                            .then(() => {
                              Alert.alert('Sent', 'Your pharmacist assistance request was submitted.');
                              router.push('/pharmacist-chat');
                            })
                            .catch((err: unknown) =>
                              Alert.alert(
                                'Could not send',
                                err instanceof Error ? err.message : 'Try again later',
                              ),
                            );
                        },
                      },
                    ],
                  );
                }}
                onReportIssue={() => {
                  if (!isAuthenticated) {
                    Alert.alert('Sign in required', 'Sign in to report incorrect medicine information.');
                    return;
                  }
                  Alert.alert('Report category', 'What is wrong?', [
                    {
                      text: 'Wrong name / strength',
                      onPress: () => {
                        void submitMedicineInfoReport({
                          category: 'wrong_identity',
                          description: `Customer reported wrong identity for ${
                            scannedProduct?.name || medicineHint || 'scan result'
                          }`,
                          productId: scannedProduct?.id,
                          pendingMedicineId: identifyResult?.pendingMedicine?.id,
                        })
                          .then(() => Alert.alert('Thanks', 'Your report was submitted for review.'))
                          .catch((err: unknown) =>
                            Alert.alert(
                              'Could not submit',
                              err instanceof Error ? err.message : 'Try again later',
                            ),
                          );
                      },
                    },
                    {
                      text: 'Wrong price / stock',
                      onPress: () => {
                        void submitMedicineInfoReport({
                          category: 'wrong_availability',
                          description: `Customer reported wrong price/stock for ${
                            scannedProduct?.name || medicineHint || 'scan result'
                          }`,
                          productId: scannedProduct?.id,
                          pendingMedicineId: identifyResult?.pendingMedicine?.id,
                        })
                          .then(() => Alert.alert('Thanks', 'Your report was submitted for review.'))
                          .catch((err: unknown) =>
                            Alert.alert(
                              'Could not submit',
                              err instanceof Error ? err.message : 'Try again later',
                            ),
                          );
                      },
                    },
                    { text: 'Cancel', style: 'cancel' },
                  ]);
                }}
                onManualSearch={() => router.push('/search')}
                onScanHistory={() => router.push('/scan-history')}
              />
            </ScrollView>
          </Animated.View>
        </View>
      ) : (
        <ScrollView
          style={styles.overlay}
          contentContainerStyle={[
            styles.aimScrollContent,
            { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 24) },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <CircleButton
              icon="chevron-back"
              backgroundColor="rgba(255,255,255,0.92)"
              onPress={() => router.back()}
            />
            <Text style={[styles.brand, styles.brandLight]}>Medicine Scanner</Text>
            <CircleButton
              icon="time-outline"
              backgroundColor="rgba(255,255,255,0.92)"
              onPress={() => router.push('/scan-history')}
            />
          </View>

          {phase === 'aim' ? (
            <Animated.View entering={FadeIn} style={styles.modeDock}>
              <View style={styles.modeCardsRow}>
                <Pressable
                  onPress={() => setAimMode('barcode')}
                  style={[styles.modeCard, aimMode === 'barcode' && styles.modeCardActive]}
                >
                  <Ionicons
                    name="barcode-outline"
                    size={18}
                    color={aimMode === 'barcode' ? '#fff' : colors.accentSoft}
                  />
                  <Text style={styles.modeCardTitle}>Barcode</Text>
                  <Text style={styles.modeCardSub}>Instant lookup</Text>
                </Pressable>
                <Pressable
                  onPress={() => setAimMode('photo')}
                  style={[styles.modeCard, aimMode === 'photo' && styles.modeCardActive]}
                >
                  <Ionicons
                    name="camera-outline"
                    size={18}
                    color={aimMode === 'photo' ? '#fff' : colors.accentSoft}
                  />
                  <Text style={styles.modeCardTitle}>Package AI</Text>
                  <Text style={styles.modeCardSub}>Photo + OCR</Text>
                </Pressable>
                <Pressable onPress={pickFromGallery} style={styles.modeCard}>
                  <Ionicons name="images-outline" size={18} color={colors.accentSoft} />
                  <Text style={styles.modeCardTitle}>Upload</Text>
                  <Text style={styles.modeCardSub}>From gallery</Text>
                </Pressable>
              </View>

              {aimMode === 'photo' ? (
                <View style={styles.uploadTypeRow}>
                  <Pressable
                    onPress={() => setUploadType('medicine_packaging')}
                    style={[
                      styles.uploadChip,
                      uploadType === 'medicine_packaging' && styles.uploadChipOn,
                    ]}
                  >
                    <Text style={styles.uploadChipText}>Medicine Packaging</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setUploadType('prescription')}
                    style={[styles.uploadChip, uploadType === 'prescription' && styles.uploadChipOn]}
                  >
                    <Text style={styles.uploadChipText}>Prescription</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.barcodeRow}>
                <Ionicons name="search-outline" size={15} color="rgba(255,255,255,0.75)" />
                <TextInput
                  value={barcodeInput}
                  onChangeText={setBarcodeInput}
                  onSubmitEditing={() => void runBarcodeLookup()}
                  placeholder="Enter barcode or SKU manually"
                  placeholderTextColor="rgba(255,255,255,0.72)"
                  style={styles.barcodeInput}
                  returnKeyType="search"
                />
                <Pressable
                  onPress={() => void runBarcodeLookup()}
                  disabled={barcodeLookingUp}
                  style={styles.barcodeGoBtn}
                >
                  <Text style={styles.barcodeGo}>{barcodeLookingUp ? 'â€¦' : 'Lookup'}</Text>
                </Pressable>
              </View>
            </Animated.View>
          ) : null}

          <View style={styles.stage}>
            <View style={styles.frame}>
              {phase === 'reading' && capturedUri ? (
                <Image source={{ uri: capturedUri }} style={styles.capturedPreview} resizeMode="cover" />
              ) : null}

              {phase === 'reading' ? <Animated.View style={[styles.scanBeam, lineStyle]} /> : null}

              <View style={[styles.corner, styles.tl]} />
              <View style={[styles.corner, styles.tr]} />
              <View style={[styles.corner, styles.bl]} />
              <View style={[styles.corner, styles.br]} />
            </View>

            {phase === 'reading' || barcodeLookingUp ? (
              <ScanStepProgress
                mode={barcodeLookingUp ? 'barcode' : 'photo'}
                hasImage={Boolean(capturedUri)}
                hasCode={Boolean(lastLiveCode || barcodeInput.trim())}
              />
            ) : phase === 'aim' ? (
              <Text style={styles.status}>
                {aimMode === 'barcode'
                  ? 'Point the camera at the medicine barcode or enter it above.'
                  : `Align your ${uploadType === 'prescription' ? 'prescription' : 'medicine box'} inside the frame, then tap capture.`}
              </Text>
            ) : null}
            {captureError && phase === 'aim' ? (
              <Text style={[styles.status, styles.errorText]}>{captureError}</Text>
            ) : null}
          </View>

          <View style={styles.controls}>
            <CircleButton
              icon="images-outline"
              size={48}
              backgroundColor="rgba(255,255,255,0.92)"
              onPress={pickFromGallery}
            />
            {phase === 'reading' || barcodeLookingUp ? (
              <View style={[styles.progressCircle, shadows.medium]}>
                <ActivityIndicator color="#fff" />
              </View>
            ) : aimMode === 'photo' ? (
              <Pressable
                onPress={takePhoto}
                disabled={capturing}
                style={({ pressed }) => [
                  styles.shutter,
                  shadows.medium,
                  pressed && { transform: [{ scale: 0.96 }] },
                ]}
              >
                <View style={styles.shutterInner} />
              </Pressable>
            ) : (
              <View style={[styles.progressCircle, shadows.medium]}>
                <Ionicons name="barcode-outline" size={28} color="#fff" />
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <CircleButton
                icon="camera-reverse-outline"
                size={48}
                backgroundColor="rgba(255,255,255,0.92)"
                onPress={() => setCameraPosition((p) => (p === 'back' ? 'front' : 'back'))}
              />
              <CircleButton
                icon={flash ? 'flash' : 'flash-off-outline'}
                size={48}
                backgroundColor="rgba(255,255,255,0.92)"
                onPress={() => setFlash((v) => !v)}
              />
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#111',
  },
  centered: {
    backgroundColor: colors.background,
  },
  darkBg: {
    backgroundColor: '#1A1A1A',
  },
  dim: {
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  overlay: {
    flex: 1,
  },
  aimScrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: 12,
  },
  header: {
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  brandLight: {
    color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowRadius: 6,
  },
  modeDock: {
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
    gap: 10,
  },
  modeCardsRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    maxWidth: 420,
  },
  modeCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: radii.md,
    backgroundColor: 'rgba(17, 24, 39, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    gap: 2,
  },
  modeCardActive: {
    backgroundColor: 'rgba(21, 158, 150, 0.88)',
    borderColor: '#fff',
  },
  modeCardTitle: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
  modeCardSub: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 10,
  },
  uploadTypeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  uploadChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(17, 24, 39, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  uploadChipOn: {
    backgroundColor: 'rgba(21, 158, 150, 0.9)',
    borderColor: '#fff',
  },
  uploadChipText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
  barcodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(17, 24, 39, 0.64)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: radii.pill,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 4,
    width: '100%',
    maxWidth: 420,
  },
  barcodeInput: {
    flex: 1,
    color: '#fff',
    fontSize: 13,
    paddingVertical: 6,
  },
  barcodeGoBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  barcodeGo: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(30,30,30,0.72)',
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  hintText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 13,
  },
  stage: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  frame: {
    width: '100%',
    maxWidth: 320,
    height: Math.min(Dimensions.get('window').height * 0.34, 270),
    borderRadius: radii.xl,
    borderWidth: 2,
    borderColor: colors.accent,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  capture: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  capturedPreview: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  corner: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderColor: '#fff',
  },
  tl: { top: 10, left: 10, borderTopWidth: 3, borderLeftWidth: 3 },
  tr: { top: 10, right: 10, borderTopWidth: 3, borderRightWidth: 3 },
  bl: { bottom: 10, left: 10, borderBottomWidth: 3, borderLeftWidth: 3 },
  br: { bottom: 10, right: 10, borderBottomWidth: 3, borderRightWidth: 3 },
  scanBeam: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: 2,
    backgroundColor: colors.accent,
    opacity: 0.9,
  },
  status: {
    marginTop: spacing.lg,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    paddingHorizontal: 20,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: spacing.xl,
  },
  shutter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#fff',
  },
  progressCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#fff',
  },
  progressText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 18,
  },
  sheet: {
    flex: 1,
    marginTop: spacing.md,
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: spacing.sm,
    ...shadows.float,
  },
  sheetScrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadows.soft,
  },
  sectionCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 8,
  },
  resultThumb: {
    width: '100%',
    height: 160,
    borderRadius: radii.lg,
    backgroundColor: colors.backgroundAlt,
    marginBottom: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D4D4D4',
    marginBottom: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: spacing.md,
  },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: spacing.lg,
  },
  recommend: {
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: spacing.sm,
  },
  productRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: 10,
  },
  thumb: {
    width: 64,
    minHeight: 64,
  },
  productName: {
    fontWeight: '700',
    color: colors.text,
  },
  productMeta: {
    marginTop: 2,
    color: colors.textSecondary,
    fontSize: 12,
  },
  productPrice: {
    marginTop: 4,
    fontWeight: '700',
    color: colors.text,
  },
  match: {
    backgroundColor: colors.accentSoft,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  matchText: {
    color: colors.accentDark,
    fontWeight: '700',
    fontSize: 12,
  },
  matchHint: {
    marginTop: 4,
    color: colors.accentDark,
    fontSize: 11,
    fontWeight: '600',
  },
  sectionHint: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  safetyNote: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginBottom: spacing.sm,
  },
  safetyBlock: {
    marginTop: 12,
    gap: 8,
  },
  safetyCard: {
    borderRadius: radii.md,
    padding: 10,
    borderWidth: 1,
  },
  safetySerious: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  safetyCaution: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  safetyInfo: {
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
  },
  safetyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 4,
  },
  safetyBody: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
  },
  offlineBanner: {
    marginTop: 6,
    color: colors.accentDark,
    fontWeight: '700',
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  permissionBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  permissionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginTop: 8,
  },
  permissionBody: {
    textAlign: 'center',
    color: colors.textSecondary,
    marginBottom: 12,
    lineHeight: 20,
  },
});
