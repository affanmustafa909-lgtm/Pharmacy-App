type DeepString<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepString<T[K]>;
};

const enSource = {
  languageName: 'English',
  scan: {
    title: 'Scan medicine',
    barcodeMode: 'Barcode',
    photoMode: 'Photo / OCR',
    aimHint: 'Align the barcode or medicine pack in the frame',
    reading: 'Reading…',
    offlineCached: 'Offline — cached result',
    offlineIdentityOnly: 'Offline — identification only',
    offlineNoMatch: 'Offline — no local match',
    offlineNotVerified: 'Not verified offline',
    onlineVerified: 'Online — verified result',
    ocrRequiresNetwork: 'Photo OCR needs an internet connection. Barcode scanning works offline with a cached catalog.',
    syncPending: 'Syncing queued scans…',
    syncDone: 'Queued scans synchronized',
    lastSynced: 'Last catalog sync',
    staleStockWarning: 'Stock and price are not available offline and may be outdated when you reconnect.',
    safetySummary: 'Safety summary',
    askPharmacist: 'Ask pharmacist about this safety concern',
    addToMedList: 'Add to my medication list',
    manageSafety: 'Manage allergies & medications',
    pendingReviewOnly: 'Pending review only — not a verified sellable product.',
    scanHistory: 'Scan history',
    manualSearch: 'Manual medicine search',
  },
  match: {
    exact: 'Exact match',
    possible: 'Possible match — confirm',
    pending_review: 'Pending medicine review',
    unidentified: 'Unidentified',
    failed: 'Analysis failed',
    default: 'Scan result',
  },
  safety: {
    title: 'Medicine safety',
    allergies: 'Allergies',
    medications: 'Medications',
    interactionCheck: 'Interaction check',
    disclaimer:
      'Safety checks use your saved allergies/medications and pharmacist-verified records only. Absence of a warning does not mean a medicine is safe.',
    legacyFreeText: 'Legacy free-text (preserved)',
    noAllergies: 'No structured allergies yet.',
    noMedications: 'No medications saved.',
    addAllergy: 'Add allergy',
    addMedication: 'Add medication',
    saveAllergy: 'Save allergy',
    saveMedication: 'Save medication',
    remove: 'Remove',
    askPharmacist: 'Ask pharmacist',
  },
  settings: {
    language: 'Language',
    languageHint: 'Medicine names stay in their original spelling.',
    notifications: 'Scanner notifications',
    assistance: 'Pharmacist assistance updates',
    reports: 'Information report updates',
    reviews: 'Medicine review updates',
    prescriptions: 'Prescription status updates',
    pushNote: 'Push alerts require Customer FCM setup. In-app inbox is always used.',
  },
  common: {
    loading: 'Loading…',
    save: 'Save',
    cancel: 'Cancel',
    signIn: 'Sign in',
    back: 'Back',
    offline: 'You are offline',
    online: 'Back online',
  },
} as const;

export type TranslationTree = DeepString<typeof enSource>;
export const en: TranslationTree = enSource;
