import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ProductVisual } from '@/components/ProductVisual';
import { toProduct, type ScanIdentifyResult } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { matchStatusLabel } from '@/lib/scanUi';
import { colors, radii, shadows, spacing } from '@/theme';

type Product = ReturnType<typeof toProduct>;

type StepState = 'done' | 'active' | 'pending';

export function ScanStepProgress({
  mode,
  hasImage,
  hasCode,
}: {
  mode: 'barcode' | 'photo';
  hasImage: boolean;
  hasCode: boolean;
}) {
  const steps: Array<{ label: string; detail: string; state: StepState }> =
    mode === 'barcode'
      ? [
          {
            label: 'Barcode captured',
            detail: hasCode ? 'Code read from scanner' : 'Reading barcode input',
            state: hasCode ? 'done' : 'active',
          },
          {
            label: 'Catalog & safety lookup',
            detail: 'Checking Hera database, store stock & safety data',
            state: hasCode ? 'active' : 'pending',
          },
        ]
      : [
          {
            label: 'Image captured',
            detail: hasImage ? 'Photo ready for upload' : 'Preparing image',
            state: hasImage ? 'done' : 'active',
          },
          {
            label: 'OCR & Gemini AI analysis',
            detail: 'Reading packaging text and visible medicine details',
            state: hasImage ? 'active' : 'pending',
          },
          {
            label: 'Catalog & safety verification',
            detail: 'Matching against verified Hera medicines',
            state: 'pending',
          },
        ];

  return (
    <View style={[styles.progressCard, shadows.medium]}>
      <View style={styles.progressHeader}>
        <ActivityIndicator color={colors.primary} size="small" />
        <Text style={styles.progressTitle}>
          {mode === 'barcode' ? 'Looking up medicine…' : 'Analyzing medicine…'}
        </Text>
      </View>
      <View style={styles.stepList}>
        {steps.map((step) => (
          <View key={step.label} style={styles.stepRow}>
            <View
              style={[
                styles.stepDot,
                step.state === 'done' && styles.stepDotDone,
                step.state === 'active' && styles.stepDotActive,
              ]}
            >
              {step.state === 'done' ? (
                <Ionicons name="checkmark" size={12} color="#fff" />
              ) : step.state === 'active' ? (
                <View style={styles.stepPulse} />
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.stepLabel,
                  step.state === 'pending' && styles.stepLabelMuted,
                ]}
              >
                {step.label}
              </Text>
              <Text style={styles.stepDetail}>{step.detail}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function statusPalette(status?: string) {
  switch (status) {
    case 'exact':
      return {
        bg: colors.chipTeal,
        fg: colors.chipTealText,
        icon: 'checkmark-circle' as const,
      };
    case 'possible':
      return {
        bg: colors.chipOrange,
        fg: colors.chipOrangeText,
        icon: 'help-circle' as const,
      };
    case 'pending_review':
      return {
        bg: colors.chipPurple,
        fg: colors.chipPurpleText,
        icon: 'time' as const,
      };
    default:
      return {
        bg: '#FEE2E2',
        fg: '#B91C1C',
        icon: 'alert-circle' as const,
      };
  }
}

function recommendedNextStep(
  identifyError: string,
  result: ScanIdentifyResult | null,
  scannedProduct: Product | null,
): string {
  if (identifyError) {
    return 'Try scanning again in brighter light, or search manually by medicine name.';
  }
  if (result?.pendingMedicine) {
    return 'This medicine was saved for pharmacist review. It cannot be ordered until verified by staff.';
  }
  if (result?.matchStatus === 'possible') {
    return 'Review the possible matches below and confirm the exact medicine with a pharmacist if unsure.';
  }
  if (scannedProduct?.rxRequired) {
    return 'Prescription required. Upload or link a valid prescription before ordering.';
  }
  if (scannedProduct && !scannedProduct.inStock) {
    return 'Identified in Hera catalog, currently out of stock at your selected store. Check other stores below.';
  }
  if (scannedProduct) {
    return 'Verified catalog match. Review safety details or add to your cart below.';
  }
  return 'Could not confirm an exact catalog match. You can request pharmacist assistance or search manually.';
}

export function ScanResultHero({
  capturedUri,
  identifyError,
  identifyResult,
  scannedProduct,
  offlineBanner,
  lastCatalogSync,
  syncText,
  staleText,
}: {
  capturedUri: string | null;
  identifyError: string;
  identifyResult: ScanIdentifyResult | null;
  scannedProduct: Product | null;
  offlineBanner: string;
  lastCatalogSync: string | null;
  syncText: string;
  staleText: string;
}) {
  const palette = identifyError
    ? { bg: '#FEE2E2', fg: '#B91C1C', icon: 'alert-circle' as const }
    : statusPalette(identifyResult?.matchStatus);

  const primaryTitle = identifyError
    ? 'Scan needs attention'
    : scannedProduct?.name ||
      identifyResult?.identified?.product?.name ||
      identifyResult?.extractedFields?.name ||
      matchStatusLabel(identifyResult?.matchStatus);

  const subtitleParts = [
    scannedProduct?.brand || identifyResult?.identified?.product?.brand,
    identifyResult?.extractedFields?.strength || identifyResult?.identified?.strength,
    identifyResult?.extractedFields?.dosageForm || identifyResult?.identified?.dosageForm,
    identifyResult?.extractedFields?.packSize,
  ].filter(Boolean);

  const verificationLabel = identifyResult?.pendingMedicine
    ? 'Pending pharmacist verification'
    : identifyResult?.verificationStatus
      ? String(identifyResult.verificationStatus).replace(/_/g, ' ')
      : scannedProduct
        ? 'Catalog verified'
        : 'Not pharmacist-verified';

  const nextActionText = recommendedNextStep(identifyError, identifyResult, scannedProduct);

  return (
    <View style={[styles.card, shadows.soft]}>
      {capturedUri ? (
        <Image source={{ uri: capturedUri }} style={styles.capturedImage} resizeMode="cover" />
      ) : null}

      <View style={styles.badgeRow}>
        <View style={[styles.statusPill, { backgroundColor: palette.bg }]}>
          <Ionicons name={palette.icon} size={14} color={palette.fg} />
          <Text style={[styles.statusPillText, { color: palette.fg }]}>
            {identifyError ? 'Error' : matchStatusLabel(identifyResult?.matchStatus)}
          </Text>
        </View>

        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: identifyResult?.pendingMedicine
                ? colors.chipPurple
                : scannedProduct
                  ? colors.accentSoft
                  : '#F1F5F9',
            },
          ]}
        >
          <Ionicons
            name={
              identifyResult?.pendingMedicine
                ? 'shield-outline'
                : scannedProduct
                  ? 'shield-checkmark'
                  : 'information-circle-outline'
            }
            size={14}
            color={
              identifyResult?.pendingMedicine
                ? colors.chipPurpleText
                : scannedProduct
                  ? colors.accentDark
                  : colors.textSecondary
            }
          />
          <Text
            style={[
              styles.statusPillText,
              {
                color: identifyResult?.pendingMedicine
                  ? colors.chipPurpleText
                  : scannedProduct
                    ? colors.accentDark
                    : colors.textSecondary,
              },
            ]}
          >
            {verificationLabel}
          </Text>
        </View>

        {scannedProduct?.rxRequired ? (
          <View style={[styles.statusPill, { backgroundColor: colors.chipOrange }]}>
            <Text style={[styles.statusPillText, { color: colors.chipOrangeText }]}>
              Rx Required
            </Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.heroTitle}>{primaryTitle}</Text>
      {subtitleParts.length > 0 ? (
        <Text style={styles.heroSub}>{subtitleParts.join(' · ')}</Text>
      ) : null}
      {identifyResult?.identified?.formula ? (
        <Text style={styles.heroFormula}>Generic / Formula: {identifyResult.identified.formula}</Text>
      ) : null}
      {identifyResult?.matchLabel ? (
        <Text style={styles.heroMeta}>{identifyResult.matchLabel}</Text>
      ) : null}

      <View style={styles.nextActionBox}>
        <Ionicons name="compass-outline" size={16} color={colors.accentDark} />
        <Text style={styles.nextActionText}>{nextActionText}</Text>
      </View>

      {offlineBanner ? (
        <View style={styles.offlineChip}>
          <Ionicons name="cloud-offline-outline" size={14} color={colors.accentDark} />
          <Text style={styles.offlineChipText}>{offlineBanner}</Text>
        </View>
      ) : null}
      {lastCatalogSync ? (
        <Text style={styles.syncMeta}>
          {syncText}: {new Date(lastCatalogSync).toLocaleString()}
        </Text>
      ) : null}
      {offlineBanner && /offline/i.test(offlineBanner) ? (
        <Text style={styles.syncMeta}>{staleText}</Text>
      ) : null}
    </View>
  );
}

export function ScanAvailabilityCard({
  scannedProduct,
  identifyResult,
  identifyLoading,
  identifyError,
  onOpenProduct,
  onAddToCart,
  onShopAtStore,
}: {
  scannedProduct: Product | null;
  identifyResult: ScanIdentifyResult | null;
  identifyLoading: boolean;
  identifyError: string;
  onOpenProduct: (productId: string) => void;
  onAddToCart: (product: Product) => void;
  onShopAtStore?: (store: {
    productId: string;
    storeId: string;
    storeName: string;
    price: number;
    stock: number;
    inStock: boolean;
  }) => void;
}) {
  if (identifyLoading) {
    return (
      <View style={[styles.card, shadows.soft]}>
        <Text style={styles.sectionTitle}>Store availability</Text>
        <View style={styles.inlineLoading}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.heroMeta}>Checking selected store stock & pricing…</Text>
        </View>
      </View>
    );
  }

  if (identifyError) {
    return (
      <View style={[styles.card, styles.errorCard]}>
        <Text style={styles.errorTitle}>Could not complete catalog lookup</Text>
        <Text style={styles.errorBody}>{identifyError}</Text>
      </View>
    );
  }

  if (!scannedProduct) {
    return (
      <View style={[styles.card, shadows.soft]}>
        <Text style={styles.sectionTitle}>Store availability</Text>
        <Text style={styles.heroMeta}>
          {identifyResult?.message ||
            'No sellable catalog product matched this scan yet. Availability is separate from medicine identification.'}
        </Text>
      </View>
    );
  }

  const selectedStore = identifyResult?.availability?.selectedStore;
  const otherStores = identifyResult?.availability?.otherStores ?? [];
  const inStock = selectedStore ? selectedStore.inStock : scannedProduct.inStock;
  const price = selectedStore ? selectedStore.price : scannedProduct.price;
  const stockCount = selectedStore ? selectedStore.stock : scannedProduct.stock;
  const detailProductId = selectedStore?.productId || scannedProduct.id;
  const fields = identifyResult?.extractedFields;

  return (
    <View style={[styles.card, shadows.soft]}>
      <Text style={styles.sectionTitle}>Medicine & store availability</Text>

      <View style={styles.medicineDetailBox}>
        <Text style={styles.medicineDetailName}>{scannedProduct.name}</Text>
        <Text style={styles.medicineDetailMeta}>
          {[scannedProduct.brand, scannedProduct.strength, scannedProduct.unitLabel]
            .filter(Boolean)
            .join(' · ') || 'Catalog match'}
        </Text>
        {fields?.genericName || scannedProduct.genericName ? (
          <Text style={styles.medicineDetailMeta}>
            Generic: {fields?.genericName || scannedProduct.genericName}
          </Text>
        ) : null}
        {fields?.dosageForm || identifyResult?.identified?.dosageForm ? (
          <Text style={styles.medicineDetailMeta}>
            Form: {fields?.dosageForm || identifyResult?.identified?.dosageForm}
          </Text>
        ) : null}
        {identifyResult?.matchLabel ? (
          <Text style={styles.medicineDetailMeta}>{identifyResult.matchLabel}</Text>
        ) : null}
      </View>

      <Pressable
        onPress={() => onOpenProduct(detailProductId)}
        style={styles.storeRowPrimary}
      >
        <ProductVisual product={scannedProduct} compact style={styles.thumb} />
        <View style={{ flex: 1 }}>
          <Text style={styles.storeName}>
            {selectedStore?.storeName || scannedProduct.storeName || 'Selected pharmacy'}
          </Text>
          <Text style={styles.priceText}>{formatMoney(price)}</Text>
          <View
            style={[
              styles.stockBadge,
              { backgroundColor: inStock ? colors.chipTeal : '#FEE2E2' },
            ]}
          >
            <Text
              style={[
                styles.stockBadgeText,
                { color: inStock ? colors.chipTealText : '#B91C1C' },
              ]}
            >
              {inStock
                ? `In stock${typeof stockCount === 'number' ? ` (${stockCount})` : ''}`
                : selectedStore
                  ? 'Out of stock at selected pharmacy'
                  : 'Out of stock'}
            </Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
      </Pressable>

      <View style={styles.availActions}>
        {!scannedProduct.rxRequired && inStock ? (
          <PrimaryButton
            label="Add to cart"
            onPress={() => onAddToCart(scannedProduct)}
            style={{ flex: 1 }}
          />
        ) : null}
        <PrimaryButton
          label="View medicine details"
          variant={!scannedProduct.rxRequired && inStock ? 'outline' : 'solid'}
          onPress={() => onOpenProduct(detailProductId)}
          style={{ flex: 1 }}
        />
      </View>

      {otherStores.length > 0 ? (
        <View style={styles.otherStoresWrap}>
          <Text style={styles.subSectionLabel}>Other Hera stores</Text>
          {otherStores.slice(0, 4).map((store) => (
            <View key={store.productId} style={styles.otherStoreRow}>
              <Pressable
                onPress={() => onOpenProduct(store.productId)}
                style={{ flex: 1 }}
              >
                <Text style={styles.otherStoreName}>{store.storeName}</Text>
                <Text style={styles.otherStoreMeta}>
                  {store.inStock ? `In stock (${store.stock})` : 'Out of stock'}
                </Text>
              </Pressable>
              <Text style={styles.otherStorePrice}>{formatMoney(store.price)}</Text>
              {store.inStock && onShopAtStore && !scannedProduct.rxRequired ? (
                <Pressable
                  onPress={() => onShopAtStore(store)}
                  style={styles.shopHereBtn}
                >
                  <Text style={styles.shopHereText}>Shop here</Text>
                </Pressable>
              ) : (
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              )}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function ScanAiExtractionCard({
  identifyResult,
  ocrText,
  medicineHint,
}: {
  identifyResult: ScanIdentifyResult | null;
  ocrText: string;
  medicineHint: string;
}) {
  const [showRawOcr, setShowRawOcr] = useState(false);
  const ai = identifyResult?.ai;
  const fields = identifyResult?.extractedFields;

  if (!ai && !identifyResult?.visionUnavailableReason && !fields && !ocrText && !medicineHint) {
    return null;
  }

  return (
    <View style={[styles.card, shadows.soft]}>
      <Text style={styles.sectionTitle}>AI & text extraction</Text>

      {ai ? (
        <View style={styles.aiBox}>
          <View style={styles.aiHeader}>
            <View style={styles.aiTitleRow}>
              <Ionicons name="sparkles-outline" size={15} color={colors.accentDark} />
              <Text style={styles.aiTitle}>
                Gemini AI ({ai.provider || 'gemini'})
              </Text>
            </View>
            <View style={[styles.statusPill, { backgroundColor: colors.chipTeal }]}>
              <Text style={[styles.statusPillText, { color: colors.chipTealText }]}>
                {ai.confidenceLevel || ai.status || 'checked'}
                {typeof ai.confidenceScore === 'number'
                  ? ` · ${Math.round(ai.confidenceScore * 100)}%`
                  : ''}
              </Text>
            </View>
          </View>
          {ai.expiryDate || ai.batchNumber ? (
            <Text style={styles.aiDetail}>
              {ai.expiryDate ? `Expiry: ${ai.expiryDate}` : ''}
              {ai.expiryDate && ai.batchNumber ? '  ·  ' : ''}
              {ai.batchNumber ? `Batch: ${ai.batchNumber}` : ''}
            </Text>
          ) : null}
          {ai.uncertainFields?.length ? (
            <Text style={styles.aiWarn}>
              Uncertain fields: {ai.uncertainFields.join(', ')}
            </Text>
          ) : null}
          {ai.uncertaintyReason ? (
            <Text style={styles.aiDetail}>{ai.uncertaintyReason}</Text>
          ) : null}
          <Text style={styles.aiDisclaimer}>
            AI extraction assists lookup only and does not replace pharmacist verification.
          </Text>
        </View>
      ) : identifyResult?.visionUnavailableReason ? (
        <View style={styles.aiUnavailableBox}>
          <Ionicons name="information-circle-outline" size={15} color={colors.textSecondary} />
          <Text style={styles.aiDetail}>{identifyResult.visionUnavailableReason}</Text>
        </View>
      ) : null}

      {fields ? (
        <View style={styles.extractedGrid}>
          {fields.name ? (
            <View style={styles.extractedItem}>
              <Text style={styles.extractedKey}>Detected name</Text>
              <Text style={styles.extractedVal}>{fields.name}</Text>
            </View>
          ) : null}
          {fields.strength ? (
            <View style={styles.extractedItem}>
              <Text style={styles.extractedKey}>Strength</Text>
              <Text style={styles.extractedVal}>{fields.strength}</Text>
            </View>
          ) : null}
          {fields.dosageForm ? (
            <View style={styles.extractedItem}>
              <Text style={styles.extractedKey}>Dosage form</Text>
              <Text style={styles.extractedVal}>{fields.dosageForm}</Text>
            </View>
          ) : null}
          {fields.packSize ? (
            <View style={styles.extractedItem}>
              <Text style={styles.extractedKey}>Pack size</Text>
              <Text style={styles.extractedVal}>{fields.packSize}</Text>
            </View>
          ) : null}
        </View>
      ) : medicineHint ? (
        <Text style={styles.aiDetail}>Hint: {medicineHint}</Text>
      ) : null}

      {ocrText ? (
        <View style={{ marginTop: 8 }}>
          <Pressable
            onPress={() => setShowRawOcr((v) => !v)}
            style={styles.ocrToggle}
          >
            <Text style={styles.ocrToggleText}>
              {showRawOcr ? 'Hide extracted packaging text' : 'View extracted packaging text'}
            </Text>
            <Ionicons
              name={showRawOcr ? 'chevron-up' : 'chevron-down'}
              size={15}
              color={colors.accentDark}
            />
          </Pressable>
          {showRawOcr ? (
            <View style={styles.ocrBox}>
              <Text style={styles.ocrBody}>{ocrText}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function ScanActionGrid({
  hasProduct,
  askPharmacistLabel,
  scanHistoryLabel,
  onScanAgain,
  onViewMedicine,
  onAskPharmacist,
  onReportIssue,
  onManualSearch,
  onScanHistory,
}: {
  hasProduct: boolean;
  askPharmacistLabel: string;
  scanHistoryLabel: string;
  onScanAgain: () => void;
  onViewMedicine: () => void;
  onAskPharmacist: () => void;
  onReportIssue: () => void;
  onManualSearch: () => void;
  onScanHistory: () => void;
}) {
  const tiles: Array<{
    label: string;
    icon: React.ComponentProps<typeof Ionicons>['name'];
    onPress: () => void;
  }> = [
    ...(hasProduct
      ? [
          {
            label: 'View medicine',
            icon: 'medkit-outline' as const,
            onPress: onViewMedicine,
          },
        ]
      : []),
    {
      label: askPharmacistLabel,
      icon: 'chatbubble-ellipses-outline' as const,
      onPress: onAskPharmacist,
    },
    {
      label: 'Report wrong info',
      icon: 'flag-outline' as const,
      onPress: onReportIssue,
    },
    {
      label: 'Manual search',
      icon: 'search-outline' as const,
      onPress: onManualSearch,
    },
    {
      label: scanHistoryLabel,
      icon: 'time-outline' as const,
      onPress: onScanHistory,
    },
  ];

  return (
    <View style={[styles.card, shadows.soft]}>
      <Text style={styles.sectionTitle}>Next actions</Text>
      <PrimaryButton label="Scan again" onPress={onScanAgain} />
      <View style={styles.actionGrid}>
        {tiles.map((tile) => (
          <Pressable
            key={tile.label}
            onPress={tile.onPress}
            style={({ pressed }) => [
              styles.actionTile,
              pressed && { opacity: 0.78 },
            ]}
          >
            <Ionicons name={tile.icon} size={18} color={colors.accentDark} />
            <Text style={styles.actionTileText} numberOfLines={2}>
              {tile.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  progressCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: radii.xl,
    padding: spacing.lg,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  progressTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  stepList: {
    gap: 10,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepDotDone: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  stepDotActive: {
    borderColor: colors.primary,
    backgroundColor: colors.accentSoft,
  },
  stepPulse: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  stepLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  stepLabelMuted: {
    color: colors.textMuted,
  },
  stepDetail: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  capturedImage: {
    width: '100%',
    height: 156,
    borderRadius: radii.md,
    backgroundColor: colors.backgroundAlt,
    marginBottom: spacing.md,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: spacing.sm,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    lineHeight: 26,
  },
  heroSub: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    marginTop: 3,
  },
  heroFormula: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accentDark,
    marginTop: 4,
  },
  heroMeta: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  nextActionBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.backgroundAlt,
    borderRadius: radii.md,
    padding: 10,
    marginTop: spacing.md,
  },
  nextActionText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: colors.text,
    fontWeight: '600',
  },
  offlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  offlineChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accentDark,
  },
  syncMeta: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 3,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 10,
  },
  inlineLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  errorTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#991B1B',
    marginBottom: 4,
  },
  errorBody: {
    fontSize: 13,
    color: '#B91C1C',
    lineHeight: 18,
  },
  storeRowPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
  },
  thumb: {
    width: 58,
    minHeight: 58,
  },
  storeName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  priceText: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
    marginTop: 2,
  },
  stockBadge: {
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 4,
  },
  stockBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  availActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  otherStoresWrap: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 6,
  },
  subSectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 2,
  },
  otherStoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.background,
  },
  otherStoreName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  otherStoreMeta: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  otherStorePrice: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.accentDark,
  },
  medicineDetailBox: {
    marginBottom: 10,
    gap: 2,
  },
  medicineDetailName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },
  medicineDetailMeta: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 17,
  },
  shopHereBtn: {
    backgroundColor: colors.accentSoft,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  shopHereText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accentDark,
  },
  aiBox: {
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 10,
    gap: 6,
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  aiTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  aiTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  aiDetail: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
  },
  aiWarn: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.chipOrangeText,
    fontWeight: '600',
  },
  aiDisclaimer: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  aiUnavailableBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    padding: 8,
  },
  extractedGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  extractedItem: {
    minWidth: '46%',
    flexGrow: 1,
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  extractedKey: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
  },
  extractedVal: {
    fontSize: 13,
    color: colors.text,
    fontWeight: '700',
    marginTop: 2,
  },
  ocrToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  ocrToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accentDark,
  },
  ocrBox: {
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
  },
  ocrBody: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  actionTile: {
    minWidth: '46%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 12,
    minHeight: 48,
  },
  actionTileText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },
});
