import { Haptics } from '@/lib/haptics';
import { router } from '@/navigation/router';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { Camera, useCameraDevice } from 'react-native-vision-camera';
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

import { Chip } from '@/components/Chip';
import { CircleButton } from '@/components/CircleButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ProductVisual } from '@/components/ProductVisual';
import { useApp } from '@/context/AppContext';
import {
  analyzeScannedImage,
  lookupProductByCode,
  submitPrescription,
  toProduct,
  type MedicineAlternative,
  type ScanIdentifyResult,
} from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { loadPendingPhoto, savePendingPhoto } from '@/lib/session';
import { colors, radii, shadows, spacing } from '@/theme';

type Phase = 'permission' | 'aim' | 'reading' | 'analyzed';
type UploadType = 'medicine_packaging' | 'prescription';

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const goBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    router.back();
  }, [navigation]);
  const cameraRef = useRef<Camera>(null);
  const device = useCameraDevice('back');
  const [permission, setPermission] = useState<'loading' | 'granted' | 'denied'>('loading');
  const [phase, setPhase] = useState<Phase>('permission');
  const [progress, setProgress] = useState(0);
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
  const [scanFileName, setScanFileName] = useState('scan.jpg');
  const [scanMimeType, setScanMimeType] = useState('image/jpeg');
  const analyzeSeq = useRef(0);
  const scanLine = useSharedValue(0);

  const { selectedStoreId, setPrescriptionNumber, isAuthenticated } = useApp();
  const scannedProduct = useMemo(() => {
    if (!identifyResult?.identified?.product) return null;
    return toProduct(identifyResult.identified.product);
  }, [identifyResult]);
  const exactAlts = identifyResult?.exactAlternatives ?? [];
  const relatedAlts = identifyResult?.relatedAlternatives ?? [];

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

  useFocusEffect(
    useCallback(() => {
      void loadPendingPhoto().then((pending) => {
        if (!pending?.imageUri) return;
        setCapturedUri(pending.imageUri);
        setScanFileName(pending.fileName || 'photo.jpg');
        setScanMimeType(pending.mimeType || 'image/jpeg');
        setUploadType(pending.uploadType);
        if (pending.scannedText) setOcrText(pending.scannedText);
        if (pending.medicineName) setMedicineHint(pending.medicineName);
        setPhase('analyzed');
        // Keep pending until successful pharmacist submit (or explicit Scan again).
        // Clearing on restore made signed-in recovery one-shot and lost the photo on leave.
      });
    }, []),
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

  useEffect(() => {
    if (phase !== 'reading') return;
    setProgress(8);
    const id = setInterval(() => {
      setProgress((prev) => Math.min(92, prev + 3));
    }, 180);
    return () => clearInterval(id);
  }, [phase]);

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
    void savePendingPhoto({
      imageUri: uri,
      fileName: fileName || 'scan.jpg',
      mimeType: mimeType || 'image/jpeg',
      uploadType,
      storeId: selectedStoreId,
      phase: 'reading',
    });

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
        setProgress(100);
        setPhase('analyzed');
        void savePendingPhoto({
          imageUri: uri,
          fileName: fileName || 'scan.jpg',
          mimeType: mimeType || 'image/jpeg',
          uploadType,
          medicineName: payload.identified?.product.name || payload.ocr.medicineHint || undefined,
          scannedText: payload.ocr.text,
          storeId: selectedStoreId,
          phase: 'analyzed',
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      })
      .catch((error: unknown) => {
        if (seq !== analyzeSeq.current) return;
        setIdentifyError(error instanceof Error ? error.message : 'Could not read this image');
        setIdentifyResult(null);
        setOcrText('');
        setMedicineHint('');
        setProgress(100);
        setPhase('analyzed');
      })
      .finally(() => {
        if (seq === analyzeSeq.current) setIdentifyLoading(false);
      });
  };

  const runBarcodeLookup = async () => {
    const code = barcodeInput.trim();
    if (!code) return;
    try {
      const product = await lookupProductByCode(code, selectedStoreId || undefined);
      router.push(`/product/${product.id}`);
    } catch (error: unknown) {
      setCaptureError(error instanceof Error ? error.message : 'No medicine matched this code');
    }
  };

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
            {[item.brand, item.genericName, item.strength, item.unitLabel].filter(Boolean).join(' · ')}
          </Text>
          <Text style={styles.productMeta}>
            {item.inStock ? `In stock${item.stock != null ? ` · ${item.stock}` : ''}` : 'Out of stock'}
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
      if (!cameraRef.current || !device || phase !== 'aim') {
        setCaptureError('Camera is unavailable. Upload a photo from your gallery instead.');
        return;
      }
      // Prefer torch off during capture when flash is handled separately — avoid dual flash conflicts.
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
          <CircleButton icon="chevron-back" onPress={goBack} />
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
      {/* Live camera only while aiming — keep inactive during OCR to avoid Android camera crashes. */}
      {phase === 'aim' && device ? (
        <Camera
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={phase === 'aim' && permission === 'granted'}
          photo
          torch={flash ? 'on' : 'off'}
          enableZoomGesture={false}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.darkBg]} />
      )}

      {/* Dim overlay */}
      <View style={[StyleSheet.absoluteFill, styles.dim]} pointerEvents="none" />

      <View style={[styles.overlay, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <CircleButton
            icon="chevron-back"
            backgroundColor="rgba(255,255,255,0.88)"
            onPress={goBack}
          />
          <Text style={[styles.brand, styles.brandLight]}>Hera</Text>
          <CircleButton
            icon="images-outline"
            backgroundColor="rgba(255,255,255,0.88)"
            onPress={pickFromGallery}
          />
        </View>

        {phase === 'aim' ? (
          <Animated.View entering={FadeIn} style={styles.hintWrap}>
            <View style={styles.uploadTypeRow}>
              <Pressable
                onPress={() => setUploadType('prescription')}
                style={[styles.uploadChip, uploadType === 'prescription' && styles.uploadChipOn]}
              >
                <Text style={styles.uploadChipText}>Prescription</Text>
              </Pressable>
              <Pressable
                onPress={() => setUploadType('medicine_packaging')}
                style={[styles.uploadChip, uploadType === 'medicine_packaging' && styles.uploadChipOn]}
              >
                <Text style={styles.uploadChipText}>Packaging</Text>
              </Pressable>
            </View>
            <View style={styles.barcodeRow}>
              <TextInput
                value={barcodeInput}
                onChangeText={setBarcodeInput}
                onSubmitEditing={() => void runBarcodeLookup()}
                placeholder="Barcode / SKU"
                placeholderTextColor="rgba(255,255,255,0.7)"
                style={styles.barcodeInput}
                returnKeyType="search"
              />
              <Pressable onPress={() => void runBarcodeLookup()}>
                <Text style={styles.barcodeGo}>Go</Text>
              </Pressable>
            </View>
            <View style={styles.hint}>
              <Ionicons name="document-text-outline" size={14} color="#fff" />
              <Text style={styles.hintText}>
                Point at your {uploadType === 'prescription' ? 'prescription' : 'medicine packaging'}
              </Text>
            </View>
          </Animated.View>
        ) : null}

        <View style={styles.stage}>
          <View style={styles.frame}>
            {/* Single preview of the real captured/gallery image — never a mock prescription. */}
            {(phase === 'reading' || phase === 'analyzed') && capturedUri ? (
              <Image source={{ uri: capturedUri }} style={styles.capturedPreview} resizeMode="cover" />
            ) : null}

            {phase === 'reading' ? (
              <Animated.View style={[styles.scanBeam, lineStyle]} />
            ) : null}

            <View style={[styles.corner, styles.tl]} />
            <View style={[styles.corner, styles.tr]} />
            <View style={[styles.corner, styles.bl]} />
            <View style={[styles.corner, styles.br]} />
          </View>

          {phase === 'reading' ? (
            <Text style={styles.status}>
              Extracting text from your photo and matching the medicine formula…
            </Text>
          ) : phase === 'aim' ? (
            <Text style={styles.status}>
              Align the prescription or medicine label inside the frame, then tap capture
            </Text>
          ) : null}
          {captureError && phase === 'aim' ? (
            <Text style={[styles.status, styles.errorText]}>{captureError}</Text>
          ) : null}
        </View>

        {phase === 'analyzed' ? (
          <Animated.View entering={FadeInDown.duration(400)} style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <View style={styles.check}>
                <Ionicons name={identifyError ? 'alert' : 'checkmark'} size={16} color="#fff" />
              </View>
              <Text style={styles.sheetTitle}>
                {identifyError ? 'Scan needs attention' : 'Prescription analyzed'}
              </Text>
            </View>

            <Text style={styles.recommend}>Extracted text (OCR)</Text>
            <Text style={styles.productMeta}>
              {ocrText ||
                (identifyError
                  ? 'No text extracted from this image.'
                  : identifyLoading
                    ? 'Reading image…'
                    : 'No readable text found.')}
            </Text>
            {medicineHint ? (
              <Text style={[styles.productMeta, { marginTop: 6 }]}>Medicine hint: {medicineHint}</Text>
            ) : null}

            <Text style={[styles.recommend, { marginTop: 12 }]}>Identified medicine</Text>
            {identifyLoading ? (
              <Text style={styles.productMeta}>Matching formula in catalog…</Text>
            ) : null}
            {identifyError ? <Text style={styles.errorText}>{identifyError}</Text> : null}
            {!identifyLoading && !identifyError && scannedProduct ? (
              <Pressable
                onPress={() => router.push(`/product/${scannedProduct.id}`)}
                style={[styles.productRow, shadows.soft]}
              >
                <ProductVisual product={scannedProduct} compact style={styles.thumb} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.productName}>{scannedProduct.name}</Text>
                  <Text style={styles.productMeta}>
                    {[
                      identifyResult?.identified?.formula &&
                        `Formula: ${identifyResult.identified.formula}`,
                      identifyResult?.identified?.strength,
                      identifyResult?.identified?.dosageForm,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  <Text style={styles.productPrice}>{formatMoney(scannedProduct.price)}</Text>
                </View>
              </Pressable>
            ) : null}
            {!identifyLoading && !identifyError && !scannedProduct ? (
              <Text style={styles.productMeta}>
                {identifyResult?.message || 'No catalog match for this scan yet.'}
              </Text>
            ) : null}

            <View style={styles.chips}>
              {identifyResult?.identified?.formula ? (
                <Chip
                  label={`Formula · ${identifyResult.identified.formula}`}
                  backgroundColor={colors.chipTeal}
                  textColor={colors.chipTealText}
                />
              ) : (
                <Chip
                  label="Formula not verified"
                  backgroundColor={colors.chipOrange}
                  textColor={colors.chipOrangeText}
                />
              )}
              {identifyResult?.identified?.strength ? (
                <Chip
                  label={identifyResult.identified.strength}
                  backgroundColor={colors.chipPurple}
                  textColor={colors.chipPurpleText}
                />
              ) : null}
            </View>

            <Text style={styles.recommend}>Same formula / Alternatives</Text>
            <Text style={styles.safetyNote}>
              {identifyResult?.safetyNote ||
                'Confirm any substitution with a pharmacist. Matching formula alone does not mean medicines are interchangeable.'}
            </Text>
            <ScrollView style={{ maxHeight: 260 }} showsVerticalScrollIndicator={false}>
              {identifyLoading ? (
                <Text style={styles.productMeta}>Loading alternatives…</Text>
              ) : null}
              {!identifyLoading && exactAlts.length === 0 && relatedAlts.length === 0 ? (
                <Text style={styles.productMeta}>
                  {identifyResult?.message || 'No same-formula alternatives found.'}
                </Text>
              ) : null}
              {exactAlts.length > 0 ? (
                <Text style={styles.sectionHint}>Exact strength & form</Text>
              ) : null}
              {exactAlts.map((item, index) => renderAlt(item, index))}
              {relatedAlts.length > 0 ? (
                <Text style={[styles.sectionHint, { marginTop: 10 }]}>
                  Related (strength or form differs)
                </Text>
              ) : null}
              {relatedAlts.map((item, index) => renderAlt(item, index + exactAlts.length))}
            </ScrollView>

            {sendMsg ? <Text style={styles.productMeta}>{sendMsg}</Text> : null}
            <PrimaryButton
              label={sending ? 'Sending…' : 'Send to pharmacist'}
              loading={sending}
              disabled={!capturedUri || !ocrText || Boolean(identifyError)}
              onPress={() => {
                if (!capturedUri || !selectedStoreId || sending || !ocrText) return;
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
                    const message = error instanceof Error ? error.message : 'Could not send prescription';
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
              style={{ marginTop: spacing.md }}
            />
            <PrimaryButton
              label="Prescription history"
              variant="outline"
              onPress={() => router.push('/prescriptions')}
              style={{ marginTop: 10 }}
            />
            <PrimaryButton
              label="Talk to pharmacist"
              variant="outline"
              onPress={() => router.push('/pharmacist-chat')}
              style={{ marginTop: 10 }}
            />
            <PrimaryButton
              label="Scan again"
              variant="outline"
              onPress={() => {
                analyzeSeq.current += 1;
                void savePendingPhoto(null);
                setCapturedUri(null);
                setProgress(0);
                setSendMsg('');
                setIdentifyResult(null);
                setIdentifyError('');
                setOcrText('');
                setMedicineHint('');
                setCaptureError('');
                setPhase('aim');
              }}
              style={{ marginTop: 10 }}
            />
          </Animated.View>
        ) : (
          <View
            style={[
              styles.controls,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
          >
            <CircleButton
              icon="images-outline"
              size={48}
              backgroundColor="rgba(255,255,255,0.92)"
              onPress={pickFromGallery}
            />
            {phase === 'reading' ? (
              <View style={[styles.progressCircle, shadows.medium]}>
                <Text style={styles.progressText}>{progress}%</Text>
              </View>
            ) : (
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
            )}
            <CircleButton
              icon={flash ? 'flash' : 'flash-off-outline'}
              size={48}
              backgroundColor="rgba(255,255,255,0.92)"
              onPress={() => setFlash((v) => !v)}
            />
          </View>
        )}
      </View>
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
  hintWrap: {
    alignItems: 'center',
    marginTop: spacing.md,
    gap: 10,
  },
  uploadTypeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  uploadChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  uploadChipOn: {
    backgroundColor: 'rgba(255,255,255,0.42)',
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
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minWidth: 220,
  },
  barcodeInput: {
    flex: 1,
    color: '#fff',
    fontSize: 13,
    paddingVertical: 4,
  },
  barcodeGo: {
    color: '#fff',
    fontWeight: '700',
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
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  frame: {
    width: '100%',
    maxWidth: 340,
    aspectRatio: 0.78,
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
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
    paddingTop: spacing.sm,
    ...shadows.float,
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
