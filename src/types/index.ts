export type Product = {
  id: string;
  name: string;
  brand: string;
  genericName?: string;
  strength?: string;
  price: number;
  unitLabel: string;
  packSize: string;
  description: string;
  longDescription: string;
  category: string;
  inStock: boolean;
  stock?: number;
  expiry?: string;
  expired?: boolean;
  batch?: string;
  rxRequired?: boolean;
  rating?: number;
  reviewCount?: number;
  matchScore?: number;
  cardTone: 'blue' | 'pink' | 'mint' | 'lavender';
  bottleTone: string;
  storeId?: string;
  storeName?: string;
  sku?: string;
  /** Local require() image or remote URI from the API */
  image?: number | { uri: string };
  /** Bundled SKU photo used only when the remote API image fails to load */
  imageFallback?: number | { uri: string };
};

export type CartItem = {
  productId: string;
  quantity: number;
};

export type Address = {
  id: string;
  label: string;
  line: string;
  street?: string;
  subCity?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  landmark?: string;
  phone?: string;
  latitude?: number | null;
  longitude?: number | null;
  isDefault?: boolean;
  /** Remote-compatible optional fields (accepted when API returns them). */
  recipientName?: string;
  houseNo?: string;
  area?: string;
  lat?: number | null;
  lng?: number | null;
  deliveryInstructions?: string;
};

export type GeocodedPlace = {
  displayName: string;
  street: string;
  subCity: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  latitude: number;
  longitude: number;
};

export type AddressInput = {
  label: string;
  line?: string;
  street?: string;
  subCity?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  landmark?: string;
  phone?: string;
  latitude?: number | null;
  longitude?: number | null;
  isDefault?: boolean;
};

export type NearbyStoreOption = {
  id: string;
  name: string;
  address: string;
  openUntil?: string;
  rating?: number;
  distanceKm?: number | null;
  deliveryFee: number;
  etaMinutes: number;
  canFulfillAll: boolean;
  availability: {
    sku: string;
    quantity: number;
    available: boolean;
    productId?: string | null;
    name: string;
    price: number | null;
    stock: number;
  }[];
};

export type CheckoutPlanStore = {
  storeId: string;
  storeName: string;
  storeAddress: string;
  items: {
    productId: string;
    name: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
  productSubtotal: number;
  deliveryCharge: number;
  serviceCharge: number;
  bfpCharge: number;
  discount: number;
  total: number;
  etaMinutes: number;
};

export type DeliveryOption = {
  id: 'standard' | 'express' | 'pickup';
  title: string;
  eta: string;
  priceLabel: string;
  highlighted?: boolean;
};

export type PaymentMethod = {
  id: string;
  type: 'cod' | 'debit_card' | 'credit_card' | 'apple_pay' | 'card' | 'other';
  label: string;
  detail?: string;
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  products?: AiChatResponse['products'];
  safety?: AiChatResponse['safety'];
  failed?: boolean;
  retryText?: string;
};

export type PharmacistChatMessage = {
  id: string;
  from: 'patient' | 'staff';
  text: string;
  at: string;
  createdAt: string;
};

/** Order-scoped rider ↔ customer message from GET/POST /orders/:number/messages */
export type OrderChatMessage = {
  id: string;
  senderRole: 'rider' | 'customer';
  senderName: string;
  body: string;
  createdAt: string;
};

export type PharmacistThreadStore = {
  id: string;
  name: string;
  address: string;
  openUntil: string;
  pharmacist?: string;
};

export type PharmacistThread = {
  id: string;
  customerId: string;
  storeId?: string | null;
  online: boolean;
  unread: number;
  store?: PharmacistThreadStore | null;
};

export type AiChatResponse = {
  available: boolean;
  provider: string | null;
  model?: string;
  errorCode?: string;
  reply: string;
  safety: {
    clinical: boolean;
    emergency: boolean;
    redirectedToPharmacist: boolean;
  };
  products?: {
    id: string;
    name: string;
    brand: string;
    genericName?: string;
    strength?: string;
    storeId?: string;
    storeName?: string;
    inStock: boolean;
    price: number;
    rxRequired: boolean;
  }[];
};

export type CurrencyCode = 'PKR' | 'USD';
export type AppCurrency = 'Rs' | '$';

export type CurrencyConfig = {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
  fractionDigits: number;
  convertsAmounts: false;
  updatedAt: string | null;
};

export type HealthTip = {
  id: string;
  title: string;
  body: string;
  icon: string;
};

export type MobileConfig = {
  heroLight: string;
  heroBold: string;
  currency?: AppCurrency;
  currencyCode?: CurrencyCode;
  currencyConfig?: CurrencyConfig;
  quickActions: { id: string; label: string; icon: string; href: string }[];
  deliveryOptions: DeliveryOption[];
  paymentMethods: PaymentMethod[];
  aiMessages: ChatMessage[];
  healthTips?: HealthTip[];
  tracking: {
    /** Optional display hint only — never invent an assigned rider from this. */
    riderName?: string;
    expressEtaMinutes: number;
    standardEtaMinutes: number;
    pickupEtaMinutes?: number;
    defaultDistanceKm: number;
  };
};

export type PromoInfo = {
  code: string;
  label: string;
  discount: number;
};

export type OrderStatusStep = {
  id: string;
  title: string;
  timeLabel?: string;
  completed: boolean;
};

export type ProductReviewStatus = 'pending' | 'approved' | 'rejected';

export type ProductReview = {
  id: string;
  orderId?: string;
  orderNumber?: string;
  orderStatus?: string;
  orderItemId?: string;
  productId?: string | null;
  productName?: string;
  productImageUrl?: string;
  productStrength?: string;
  productUnitLabel?: string;
  storeId?: string;
  storeName?: string;
  rating: number;
  comment: string;
  photos: string[];
  status: ProductReviewStatus;
  canEdit: boolean;
  moderationNotes?: string;
  moderatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PublicProductReview = {
  id: string;
  rating: number;
  comment: string;
  photos: string[];
  customerName: string;
  verifiedPurchase: boolean;
  createdAt: string;
};

export type ProductRatingSummary = {
  averageRating: number;
  totalReviews: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
};

export type OrderItem = {
  id?: string;
  productId?: string | null;
  name: string;
  sku: string;
  imageUrl?: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  productReview?: ProductReview | null;
};

export type Order = {
  id: string;
  /** All order numbers from a multi-store split checkout (includes primary id). */
  relatedOrderIds?: string[];
  total: number;
  itemCount: number;
  deliveryType: DeliveryOption['id'];
  paymentLabel: string;
  paymentStatus?: string;
  transactionId?: string | null;
  createdAt: string;
  status?: string;
  storeName?: string;
  storeAddress?: string;
  openUntil?: string;
  addressLine?: string;
  recipientName?: string;
  recipientPhone?: string;
  /** Backend-assigned rider name when known; null/empty means unassigned. */
  riderName: string | null;
  riderPhone?: string | null;
  waitingForRider?: boolean;
  etaMinutes: number;
  distanceKm: number;
  steps: OrderStatusStep[];
  productSubtotal?: number;
  deliveryCharge?: number;
  serviceCharge?: number;
  bfpCharge?: number;
  discount?: number;
  items?: OrderItem[];
  html?: string;
};

export type Reminder = {
  id: string;
  medicine: string;
  time: string;
  frequency: string;
  enabled: boolean;
  productId?: string | null;
  orderNumber?: string | null;
  snoozedUntil?: string | null;
  kind?: 'dose' | 'reorder' | string;
  intervalDays?: number;
  nextFireAt?: string | null;
  lastNotifiedAt?: string | null;
};

export type BuyAgainLine = {
  sku: string;
  name: string;
  quantity: number;
  productId?: string;
  storeId?: string;
  price?: number;
  previousPrice?: number;
  stock?: number;
  rxRequired?: boolean;
  available: boolean;
  reason?: string | null;
};

export type BuyAgainResult = {
  orderNumber: string;
  storeId: string;
  storeName?: string;
  lines: BuyAgainLine[];
};

export type PharmacyWeeklyHours = Record<string, { open: string; close: string } | null>;

export type Pharmacy = {
  id: string;
  name: string;
  distance: string;
  deliveryDistanceKm?: number | null;
  openUntil: string;
  rating: number;
  address: string;
  city?: string;
  country?: string;
  deliveryCities?: string[];
  maxDeliveryDistanceKm?: number | null;
  phone?: string;
  pharmacist?: string;
  mapLat?: number | null;
  mapLng?: number | null;
  weeklyHours?: PharmacyWeeklyHours;
  closedDays?: string[];
  status?: string;
  isOpen?: boolean;
  acceptingOrders?: boolean;
  available?: boolean;
  orderEligible?: boolean;
  orderEligibilityReason?: string | null;
};

export type SearchSuggestion = {
  type: string;
  label: string;
  q: string;
};

export type StoreAvailability = {
  productId: string;
  storeId: string;
  storeName: string;
  address: string;
  openUntil: string;
  price: number;
  stock: number;
  inStock: boolean;
  expired: boolean;
  expiry: string;
  batch: string;
};

export type DetectedMedicine = {
  name?: string;
  strength?: string;
  form?: string;
  packSize?: string;
  confidence?: number;
  unclear?: boolean;
};

export type CatalogPhotoMatch = {
  productId: string;
  storeId: string;
  storeName: string;
  sku: string;
  name: string;
  genericName: string;
  strength: string;
  form: string;
  packSize: string;
  price: number;
  stock: number;
  inStock: boolean;
  rxRequired: boolean;
  score: number;
};

export type MatchTier = 'exact' | 'same_strength' | 'same_form' | 'formula_only';

/** Same-formula / related medicine from catalog scan / alternatives APIs. */
export type AlternativeMedicine = {
  id: string;
  storeId: string;
  storeName?: string;
  sku: string;
  name: string;
  brand: string;
  genericName: string;
  strength: string;
  unitLabel: string;
  price: number;
  stock: number;
  inStock: boolean;
  rxRequired: boolean;
  matchTier?: MatchTier;
  matchLabel?: string;
};

export type MedicineIdentifyResult = {
  identified: {
    product: AlternativeMedicine;
    formulaVerified: boolean;
    formula: string;
    strength: string;
    dosageForm: string;
  } | null;
  exactAlternatives: AlternativeMedicine[];
  relatedAlternatives: AlternativeMedicine[];
  formulaVerified: boolean;
  message: string;
  safetyNote: string;
  queryUsed?: string;
  ocr?: {
    text: string;
    medicineHint: string;
    confidence: number;
  };
};

export type Prescription = {
  id: string;
  number: string;
  status: string;
  uploadType?: 'medicine_packaging' | 'prescription' | string;
  medicineName: string;
  imageUrl: string;
  imageReadable?: boolean;
  scannedText: string;
  detectedDetails?: DetectedMedicine;
  linkedProductId?: string | null;
  verifiedItems: {
    name: string;
    strength?: string;
    quantity?: string;
    approvedQty?: number;
    sku?: string;
    packSize?: string;
    unitLabel?: string;
    productId?: string;
  }[];
  customerNote: string;
  notes: string;
  storeId: string;
  storeName: string;
  storeAddress?: string;
  submittedAt: string;
  updatedAt?: string;
};

export type AppNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  read: boolean;
  createdAt: string;
};

/** Pharmacy/order review returned by POST /reviews/orders/:number and GET /reviews/mine */
export type StoreReview = {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
  orderNumber: string;
  orderStatus: string;
  storeId: string;
  storeName: string;
};
