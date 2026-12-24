import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import {
  DEFAULT_MOBILE_CONFIG,
  DELIVERY_OPTIONS as FALLBACK_DELIVERY,
  PAYMENT_METHODS as FALLBACK_PAYMENTS,
} from '../data/dummy';
import {
  addFavorite,
  clearCustomerSession,
  createAddress,
  deleteAddress,
  hasCustomerSession,
  loadCatalog,
  loadMobileConfig,
  loadMyAddresses,
  loadMyFavorites,
  loadMyOrders,
  loadNearbyStores,
  loadNotifications,
  loadProduct,
  loadProfile,
  loadStores,
  loadSystemCurrency,
  loginCustomer,
  persistCustomerSession,
  placeCheckout,
  planCheckout,
  registerCustomer,
  removeFavorite,
  restoreCustomerSession,
  setSessionInvalidatedListener,
  simulateCardPayment,
  updateAddress,
  validatePromo,
  type AuthCredentials,
  type AuthSession,
  type ChargeQuote,
  type ProfileUser,
  type RegisterCustomerInput,
} from '../lib/api';
import {
  getCurrencyConfig,
  hydrateCurrencyFromCache,
  setAppCurrency,
  subscribeCurrency,
} from '../lib/currency';
import type { CurrencyCode } from '../types';
import {
  cardMethodFromPayment,
  isCodPaymentLabel,
  isPlaceholderAddressId,
  isSimulatedCardPayment,
} from '../lib/customerCleanup';
import { clearPersistedCart, loadPersistedCart, persistCart } from '../lib/cartStorage';
import {
  checkoutItemsFingerprint,
  remapCartToStoreCatalog,
} from '../lib/checkoutStore';
import {
  normalizeCheckoutAddressCoords,
  validateCheckoutCityMatchesPin,
} from '../lib/checkoutAddress';
import {
  buildCardPaymentFingerprint,
  newCardPaymentIdempotencyKey,
  shouldReusePendingCardPayment,
  type PendingCardPayment,
} from '../lib/paymentRetry';
import {
  loadPendingCheckout,
  loadStoredStoreId,
  savePendingCheckout,
  savePendingPhoto,
  saveStoredStoreId,
  type PendingCheckout,
} from '../lib/session';
import type {
  Address,
  AddressInput,
  CartItem,
  CheckoutPlanStore,
  DeliveryOption,
  MobileConfig,
  NearbyStoreOption,
  Order,
  PaymentMethod,
  Pharmacy,
  Product,
  PromoInfo,
} from '../types';

export type AuthStatus = 'unknown' | 'signedOut' | 'signedIn';

type CheckoutPlan = {
  split: boolean;
  stores: CheckoutPlanStore[];
  combinedTotal: number;
  message: string | null;
};

type AppContextValue = {
  authStatus: AuthStatus;
  /** Derived from a signed-in customer session (remote account-settings compatibility). */
  isAuthenticated: boolean;
  signIn: (input: AuthCredentials) => Promise<void>;
  signUp: (
    input: RegisterCustomerInput,
  ) => Promise<{ status: 'session' } | { status: 'verify'; email: string }>;
  completeEmailVerification: (session: AuthSession) => Promise<void>;
  signOut: () => Promise<void>;
  products: Product[];
  stores: Pharmacy[];
  selectedStoreId: string | null;
  selectedStore: Pharmacy | null;
  setSelectedStoreId: (id: string) => void;
  /** Awaitable store switch that remaps cart SKUs onto the selected pharmacy catalog. */
  selectStoreForCheckout: (id: string) => Promise<{ remapped: CartItem[]; products: Product[] }>;
  /** Prefer a pharmacy for checkout without remapping multi-store cart lines. */
  preferCheckoutStoreId: (id: string) => void;
  catalogStatus: 'loading' | 'ready' | 'error';
  catalogError: string;
  user: ProfileUser | null;
  orderCount: number;
  quote: ChargeQuote | null;
  cart: CartItem[];
  favorites: string[];
  favoritesStatus: 'idle' | 'loading' | 'ready' | 'error';
  favoritesError: string;
  promoApplied: boolean;
  activePromo: PromoInfo | null;
  mobileConfig: MobileConfig;
  addresses: Address[];
  deliveryOptions: DeliveryOption[];
  paymentMethods: PaymentMethod[];
  selectedAddressId: string;
  selectedDeliveryId: 'standard' | 'express' | 'pickup';
  selectedPaymentId: string;
  prescriptionNumber: string | null;
  quoteError: string;
  lastOrder: Order | null;
  unreadNotificationCount: number;
  refreshUnreadNotifications: (knownCount?: number) => Promise<number>;
  /** Admin-controlled display currency (PKR/USD). Amounts are not converted. */
  currencyCode: CurrencyCode;
  cartCount: number;
  subtotal: number;
  discount: number;
  total: number;
  storeSwitchMessage: string;
  pendingCheckout: PendingCheckout | null;
  beginCheckout: () => 'checkout' | 'auth';
  clearPendingCheckout: () => void;
  nearbyStores: NearbyStoreOption[];
  nearbyMessage: string | null;
  nearbyLoading: boolean;
  nearbyStatus: 'idle' | 'loading' | 'ready' | 'unavailable' | 'error';
  refreshNearbyStores: () => Promise<void>;
  checkoutPlan: CheckoutPlan | null;
  refreshCheckoutPlan: () => Promise<void>;
  confirmSplit: boolean;
  setConfirmSplit: (value: boolean) => void;
  pickupName: string;
  pickupPhone: string;
  setPickupName: (value: string) => void;
  setPickupPhone: (value: string) => void;
  getProduct: (productId: string) => Product | undefined;
  /** Keep product metadata for cart lines across store catalog switches. */
  rememberProducts: (rows: Product[]) => void;
  refreshCatalog: () => Promise<void>;
  addToCart: (productId: string, quantity?: number) => void;
  /** Add using a concrete product (store browse) without requiring it in the active catalog. */
  addProductToCart: (product: Product, quantity?: number) => void;
  removeFromCart: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  refreshFavorites: () => Promise<string[]>;
  toggleFavorite: (productId: string) => Promise<void>;
  applyPromo: (code: string) => Promise<boolean>;
  clearPromo: () => void;
  setSelectedAddressId: (id: string) => void;
  setSelectedDeliveryId: (id: 'standard' | 'express' | 'pickup') => void;
  setSelectedPaymentId: (id: string) => void;
  setPrescriptionNumber: (number: string | null) => void;
  replaceCart: (items: CartItem[]) => void;
  refreshAddresses: () => Promise<Address[]>;
  addAddress: (input: AddressInput) => Promise<Address>;
  editAddress: (id: string, input: Partial<AddressInput>) => Promise<Address>;
  removeAddress: (id: string) => Promise<void>;
  setDefaultAddress: (id: string) => Promise<Address>;
  placeOrder: (cardDetails?: {
    cardholderName: string;
    cardNumber: string;
    expiry: string;
    cvv: string;
  }) => Promise<Order>;
  updateLastOrderProgress: (distanceKm: number, etaMinutes: number, completedSteps: number) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authStatus, setAuthStatus] = useState<AuthStatus>('unknown');
  const [products, setProducts] = useState<Product[]>([]);
  /** Survives focused-catalog switches so multi-store cart lines stay visible. */
  const [productById, setProductById] = useState<Record<string, Product>>({});
  const productByIdRef = useRef<Record<string, Product>>({});
  const [stores, setStores] = useState<Pharmacy[]>([]);
  const [selectedStoreId, setSelectedStoreIdState] = useState<string | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [catalogError, setCatalogError] = useState('');
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [orderCount, setOrderCount] = useState(0);
  const [quote, setQuote] = useState<ChargeQuote | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesStatus, setFavoritesStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [favoritesError, setFavoritesError] = useState('');
  const [activePromo, setActivePromo] = useState<PromoInfo | null>(null);
  const pendingCardPaymentRef = useRef<PendingCardPayment | null>(null);
  const placeOrderInFlightRef = useRef(false);
  const checkoutIdempotencyRef = useRef<string | null>(null);
  const nearbyRequestId = useRef(0);
  const [mobileConfig, setMobileConfig] = useState<MobileConfig>(DEFAULT_MOBILE_CONFIG);
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>(() => getCurrencyConfig().code);
  // Never seed signed-in address state with dummy a1/a2 NYC fallbacks.
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<'standard' | 'express' | 'pickup'>('express');
  const [prescriptionNumber, setPrescriptionNumber] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [storeSwitchMessage, setStoreSwitchMessage] = useState('');
  const [selectedPaymentId, setSelectedPaymentId] = useState(FALLBACK_PAYMENTS[0]?.id ?? 'cod');
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<CheckoutPlan | null>(null);
  const [confirmSplit, setConfirmSplit] = useState(false);
  const [nearbyStores, setNearbyStores] = useState<NearbyStoreOption[]>([]);
  const [nearbyMessage, setNearbyMessage] = useState<string | null>(null);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [pickupName, setPickupName] = useState('');
  const [pickupPhone, setPickupPhone] = useState('');
  const selectedStore = stores.find((store) => store.id === selectedStoreId) ?? null;

  const deliveryOptions = mobileConfig.deliveryOptions?.length
    ? mobileConfig.deliveryOptions
    : FALLBACK_DELIVERY;
  const paymentMethods = mobileConfig.paymentMethods?.length
    ? mobileConfig.paymentMethods
    : FALLBACK_PAYMENTS;
  const promoApplied = Boolean(activePromo);

  const nearbyStatus = useMemo(() => {
    if (selectedDeliveryId === 'pickup') return 'idle' as const;
    if (!selectedAddressId) return 'idle' as const;
    if (nearbyLoading) return 'loading' as const;
    if (nearbyStores.length > 0) return 'ready' as const;
    if (nearbyMessage && /could not|try again|failed/i.test(nearbyMessage)) return 'error' as const;
    if (nearbyMessage) return 'unavailable' as const;
    return 'idle' as const;
  }, [selectedDeliveryId, selectedAddressId, nearbyLoading, nearbyStores.length, nearbyMessage]);

  const bootstrapAuthenticatedSession = useCallback(async (sessionUser?: ProfileUser | null) => {
    setCatalogStatus('loading');
    setCatalogError('');
    try {
      const nextUser = sessionUser ?? (await loadProfile());

      if (nextUser.role !== 'CUSTOMER') {
        await clearCustomerSession();
        setUser(null);
        setAuthStatus('signedOut');
        throw new Error('This app is for customer accounts only. Sign in with a customer account.');
      }

      if (nextUser) setUser(nextUser);

      const [nextStores, nextOrders, mobile, nextAddresses, notifications, nextFavorites] =
        await Promise.all([
          loadStores().catch(() => [] as Pharmacy[]),
          loadMyOrders().catch(() => []),
          loadMobileConfig().catch(() => null),
          // Failed address load must not invent saved addresses for signed-in users.
          loadMyAddresses().catch(() => [] as Address[]),
          loadNotifications().catch(() => ({ unreadCount: 0, notifications: [] })),
          loadMyFavorites()
            .then((payload) => {
              setFavoritesStatus('ready');
              setFavoritesError('');
              return payload.productIds ?? [];
            })
            .catch((error: unknown) => {
              setFavoritesStatus('error');
              setFavoritesError(
                error instanceof Error ? error.message : 'Could not load favorites',
              );
              return [] as string[];
            }),
        ]);
      if (!hasCustomerSession()) {
        throw new Error('Customer session expired. Please sign in again.');
      }
      setFavorites(nextFavorites);
      setStores(nextStores);
      const storedStoreId = await loadStoredStoreId().catch(() => null);
      const preferredStoreId =
        storedStoreId && nextStores.some((store) => store.id === storedStoreId)
          ? storedStoreId
          : null;
      const eligibleStoreId =
        nextStores.find(
          (store) => store.orderEligible !== false && store.available !== false,
        )?.id ??
        nextStores.find((store) => store.orderEligible !== false)?.id ??
        null;
      const firstStoreId = preferredStoreId ?? eligibleStoreId ?? nextStores[0]?.id ?? null;
      setSelectedStoreIdState(firstStoreId);
      if (firstStoreId) void saveStoredStoreId(firstStoreId);
      // Catalog/network failures must not wipe a valid restored session.
      const nextProducts = await loadCatalog(
        firstStoreId ? { storeId: firstStoreId } : undefined,
      ).catch(() => [] as Product[]);
      setProducts(nextProducts);
      if (nextProducts.length) {
        const nextMap = { ...productByIdRef.current };
        for (const product of nextProducts) nextMap[product.id] = product;
        productByIdRef.current = nextMap;
        setProductById(nextMap);
      }
      if (!nextProducts.length) {
        setCatalogError(
          firstStoreId && nextStores.find((store) => store.id === firstStoreId)?.orderEligible === false
            ? nextStores.find((store) => store.id === firstStoreId)?.orderEligibilityReason ||
                'This store is not accepting orders right now.'
            : 'Could not load medicines. Pull to refresh or check your connection.',
        );
      }
      setOrderCount(nextOrders.length);
      setUnreadNotificationCount(notifications.unreadCount ?? 0);
      if (mobile) {
        setAppCurrency(
          mobile.config.currencyConfig ??
            mobile.config.currencyCode ??
            mobile.config.currency ??
            'PKR',
          { fromServer: true },
        );
        setMobileConfig(mobile.config);
        const nextPayments = mobile.config.paymentMethods?.length
          ? mobile.config.paymentMethods
          : FALLBACK_PAYMENTS;
        setSelectedPaymentId((prev) => {
          if (nextPayments.some((method) => method.id === prev)) return prev;
          const cod = nextPayments.find((method) => method.type === 'cod' || method.id === 'cod');
          return cod?.id ?? nextPayments[0].id;
        });
        const nextDelivery =
          mobile.config.deliveryOptions?.find((option) => option.highlighted)?.id ??
          mobile.config.deliveryOptions?.[0]?.id ??
          'express';
        setSelectedDeliveryId(nextDelivery);
      }
      try {
        const systemCurrency = await loadSystemCurrency();
        setAppCurrency(systemCurrency.currency, { fromServer: true });
      } catch {
        // keep mobile-config / cached currency
      }
      const realAddresses = nextAddresses.filter((item) => !isPlaceholderAddressId(item.id));
      if (realAddresses.length) {
        setAddresses(realAddresses);
        setSelectedAddressId((prev) =>
          realAddresses.some((item) => item.id === prev) ? prev : realAddresses[0].id,
        );
      } else {
        setAddresses([]);
        setSelectedAddressId('');
      }
      setCatalogStatus('ready');
      setAuthStatus('signedIn');
      // FCM token register is best-effort; inbox/Activity Center remains primary.
      void import('@/lib/pushNotifications').then(({ bootstrapCustomerPush }) =>
        bootstrapCustomerPush().catch(() => undefined),
      );
    } catch (error: unknown) {
      setCatalogStatus('error');
      setCatalogError(error instanceof Error ? error.message : 'Could not load medicines');
      throw error;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const restoreSession = async () => {
      try {
        const restored = await restoreCustomerSession();
        if (cancelled) return;
        if (!restored || !hasCustomerSession()) {
          setAuthStatus('signedOut');
          setCatalogStatus('ready');
          return;
        }

        await bootstrapAuthenticatedSession();
      } catch (error: unknown) {
        if (cancelled) return;
        const status =
          typeof error === 'object' && error !== null && 'status' in error
            ? Number((error as { status?: number }).status)
            : undefined;
        if (status === 401) {
          await clearCustomerSession();
          setUser(null);
          setAuthStatus('signedOut');
          return;
        }
        // Keep Keychain session on transient bootstrap failures (catalog/network).
        if (hasCustomerSession()) {
          setAuthStatus('signedIn');
          setCatalogStatus('error');
          setCatalogError(
            error instanceof Error ? error.message : 'Could not finish loading your session',
          );
          return;
        }
        setUser(null);
        setAuthStatus('signedOut');
      }
    };

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [bootstrapAuthenticatedSession]);

  const signIn = useCallback(
    async (input: AuthCredentials) => {
      const session = await loginCustomer(input);
      if (session.user.role !== 'CUSTOMER') {
        await clearCustomerSession();
        setUser(null);
        setAuthStatus('signedOut');
        throw new Error('This app is for customer accounts only. Sign in with a customer account.');
      }
      try {
        await persistCustomerSession(session.token);
        setUser(session.user);
        await bootstrapAuthenticatedSession(session.user);
      } catch (error) {
        await clearCustomerSession();
        setUser(null);
        setAuthStatus('signedOut');
        throw error;
      }
    },
    [bootstrapAuthenticatedSession],
  );

  const completeEmailVerification = useCallback(
    async (session: AuthSession) => {
      if (session.user.role !== 'CUSTOMER') {
        throw new Error('Use the customer sign-up form for shopper accounts.');
      }
      await persistCustomerSession(session.token);
      setUser(session.user);
      await bootstrapAuthenticatedSession(session.user);
    },
    [bootstrapAuthenticatedSession],
  );

  const signUp = useCallback(
    async (input: RegisterCustomerInput) => {
      const result = await registerCustomer(input);
      if (result.kind === 'verify') {
        return { status: 'verify' as const, email: result.email };
      }
      const session = result.session;
      if (session.user.role !== 'CUSTOMER') {
        await clearCustomerSession();
        setUser(null);
        setAuthStatus('signedOut');
        throw new Error('Use the customer sign-up form for shopper accounts.');
      }
      try {
        await completeEmailVerification(session);
        return { status: 'session' as const };
      } catch (error) {
        await clearCustomerSession();
        setUser(null);
        setAuthStatus('signedOut');
        throw error;
      }
    },
    [bootstrapAuthenticatedSession, completeEmailVerification],
  );

  const signOut = useCallback(async () => {
    const previousUserId = user?.id;
    await clearCustomerSession();
    await clearPersistedCart();
    setPendingCheckout(null);
    void savePendingCheckout(null);
    await savePendingPhoto(null);
    if (previousUserId) {
      void import('@/lib/offlineScanner').then(({ clearAccountOfflineData }) =>
        clearAccountOfflineData(previousUserId),
      );
    }
    setAuthStatus('signedOut');
    setUser(null);
    setProducts([]);
    setProductById({});
    setStores([]);
    setSelectedStoreIdState(null);
    void saveStoredStoreId(null);
    setOrderCount(0);
    setQuote(null);
    setCart([]);
    setFavorites([]);
    setFavoritesStatus('idle');
    setFavoritesError('');
    pendingCardPaymentRef.current = null;
    setActivePromo(null);
    setMobileConfig(DEFAULT_MOBILE_CONFIG);
    setAddresses([]);
    setSelectedAddressId('');
    setSelectedDeliveryId('express');
    setPrescriptionNumber(null);
    setQuoteError('');
    setStoreSwitchMessage('');
    setSelectedPaymentId(FALLBACK_PAYMENTS[0]?.id ?? 'cod');
    setLastOrder(null);
    setUnreadNotificationCount(0);
    setCatalogStatus('ready');
    setCatalogError('');
    setCheckoutPlan(null);
    setConfirmSplit(false);
    setNearbyStores([]);
    setNearbyMessage(null);
  }, [user?.id]);

  const refreshUnreadNotifications = useCallback(async (knownCount?: number) => {
    if (typeof knownCount === 'number') {
      setUnreadNotificationCount(knownCount);
      return knownCount;
    }
    if (!hasCustomerSession()) {
      setUnreadNotificationCount(0);
      return 0;
    }
    try {
      const payload = await loadNotifications();
      const count = payload.unreadCount ?? 0;
      setUnreadNotificationCount(count);
      return count;
    } catch {
      // Keep last known count; home will retry on next focus.
      let retained = 0;
      setUnreadNotificationCount((prev) => {
        retained = prev;
        return prev;
      });
      return retained;
    }
  }, []);

  const [cartReady, setCartReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([loadPersistedCart(), loadPendingCheckout()]).then(([items, pending]) => {
      if (cancelled) return;
      if (items.length) setCart(items);
      if (pending) setPendingCheckout(pending);
      // Mark ready in the same turn as restored cart so the persist effect
      // does not write [] and wipe Keychain before hydration completes.
      setCartReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // Skip until Keychain restore finishes; otherwise mount-time cart=[] clears storage.
    if (!cartReady) return;
    void persistCart(cart);
  }, [cart, cartReady]);

  useEffect(() => {
    return subscribeCurrency(() => setCurrencyCode(getCurrencyConfig().code));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const refreshCurrency = async () => {
      try {
        const payload = await loadSystemCurrency();
        if (cancelled) return;
        setAppCurrency(payload.currency, { fromServer: true });
      } catch {
        // Keep last known / cached value when offline.
      }
    };
    void (async () => {
      await hydrateCurrencyFromCache();
      if (cancelled) return;
      await refreshCurrency();
    })();
    const interval = setInterval(() => {
      void refreshCurrency();
    }, 15_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshCurrency();
        if (hasCustomerSession()) void refreshUnreadNotifications();
      }
    });
    return () => {
      cancelled = true;
      clearInterval(interval);
      sub.remove();
    };
  }, [refreshUnreadNotifications]);

  const rememberProducts = useCallback((rows: Product[]) => {
    if (!rows.length) return;
    setProductById((prev) => {
      const next = { ...prev };
      for (const product of rows) next[product.id] = product;
      productByIdRef.current = next;
      return next;
    });
  }, []);

  const getProduct = useCallback(
    (productId: string) => productById[productId] ?? products.find((product) => product.id === productId),
    [productById, products],
  );

  const hydrateCartProducts = useCallback(
    async (items: CartItem[]) => {
      const known = productByIdRef.current;
      const missing = items
        .map((item) => item.productId)
        .filter((productId) => !known[productId]);
      if (!missing.length) return;
      const fetched = await Promise.all(
        missing.map((productId) => loadProduct(productId).catch(() => null)),
      );
      const rows = fetched.filter((product): product is Product => Boolean(product));
      if (rows.length) rememberProducts(rows);
    },
    [rememberProducts],
  );

  useEffect(() => {
    if (!cart.length) return;
    void hydrateCartProducts(cart);
  }, [cart, hydrateCartProducts]);

  const refreshCatalog = useCallback(async () => {
    try {
      const [nextStores, nextOrders, mobile, nextAddresses] = await Promise.all([
        loadStores().catch(() => [] as Pharmacy[]),
        loadMyOrders().catch(() => [] as Awaited<ReturnType<typeof loadMyOrders>>),
        loadMobileConfig().catch(() => null),
        loadMyAddresses().catch(() => null),
      ]);
      setStores(nextStores);
      const storeId =
        selectedStoreId && nextStores.some((store) => store.id === selectedStoreId)
          ? selectedStoreId
          : nextStores.find(
              (store) => store.orderEligible !== false && store.available !== false,
            )?.id ??
            nextStores.find((store) => store.orderEligible !== false)?.id ??
            nextStores[0]?.id ??
            null;
      // Refreshing must not silently remap the shopping store when the prior
      // selection disappeared — only fall back if the stored id is gone.
      if (storeId !== selectedStoreId) {
        setSelectedStoreIdState(storeId);
        if (storeId) void saveStoredStoreId(storeId);
      }
      const nextProducts = await loadCatalog(storeId ? { storeId } : undefined);
      setProducts(nextProducts);
      rememberProducts(nextProducts);
      setOrderCount(nextOrders.length);
      if (mobile) {
        setAppCurrency(
          mobile.config.currencyConfig ??
            mobile.config.currencyCode ??
            mobile.config.currency ??
            'PKR',
          { fromServer: true },
        );
        setMobileConfig(mobile.config);
      }
      try {
        const systemCurrency = await loadSystemCurrency();
        setAppCurrency(systemCurrency.currency, { fromServer: true });
      } catch {
        // keep last known currency from mobile-config / cache
      }
      if (nextAddresses?.length) {
        setAddresses(nextAddresses);
        setSelectedAddressId((prev) =>
          nextAddresses.some((item) => item.id === prev) ? prev : nextAddresses[0].id,
        );
      }
      setCatalogStatus('ready');
      const selectedMeta = storeId ? nextStores.find((store) => store.id === storeId) : null;
      if (selectedMeta && selectedMeta.orderEligible === false) {
        setCatalogError(
          selectedMeta.orderEligibilityReason || 'This store is not accepting orders right now.',
        );
      } else {
        setCatalogError('');
      }
      // Keep multi-store cart lines that are not in the focused store catalog.
      // Only drop lines that map to this catalog and are confirmed out of stock.
      let keptCart: CartItem[] = [];
      setCart((prev) => {
        keptCart = prev.filter((item) => {
          const match = nextProducts.find((product) => product.id === item.productId);
          if (!match) return true;
          return match.inStock;
        });
        return keptCart;
      });
      void hydrateCartProducts(keptCart);
    } catch (error: unknown) {
      setCatalogStatus('error');
      setCatalogError(error instanceof Error ? error.message : 'Could not refresh medicines');
    }
  }, [hydrateCartProducts, rememberProducts, selectedStoreId]);

  const selectStoreForCheckout = useCallback(async (id: string) => {
    const previousStoreId = selectedStoreId;
    const previousCart = cart;
    const previousProducts = Object.values(productByIdRef.current);
    setSelectedStoreIdState(id);
    void saveStoredStoreId(id);
    setActivePromo(null);
    setCatalogStatus('loading');
    setStoreSwitchMessage('');
    try {
      const nextProducts = await loadCatalog({ storeId: id });
      const { remapped, dropped } = remapCartToStoreCatalog(
        previousCart,
        previousProducts.length ? previousProducts : products,
        nextProducts,
      );
      setProducts(nextProducts);
      rememberProducts(nextProducts);
      setCart(remapped);
      if (previousCart.length) {
        setStoreSwitchMessage(
          dropped
            ? `Switched stores. ${remapped.length} item(s) kept, ${dropped} unavailable at the new store.`
            : 'Switched stores. Cart prices and stock were rechecked.',
        );
      }
      setCatalogStatus('ready');
      setCatalogError('');
      return { remapped, products: nextProducts };
    } catch (error: unknown) {
      setCatalogStatus('error');
      setCatalogError(error instanceof Error ? error.message : 'Could not load store products');
      if (previousStoreId) {
        setSelectedStoreIdState(previousStoreId);
        void saveStoredStoreId(previousStoreId);
      }
      throw error;
    }
  }, [cart, products, rememberProducts, selectedStoreId]);

  const setSelectedStoreId = useCallback(
    (id: string) => {
      void selectStoreForCheckout(id).catch(() => undefined);
    },
    [selectStoreForCheckout],
  );

  const preferCheckoutStoreId = useCallback((id: string) => {
    setSelectedStoreIdState(id);
    void saveStoredStoreId(id);
  }, []);

  // Mid-request 401 clears Keychain in api.ts — mirror that into React so AuthNavigator becomes reachable.
  useEffect(() => {
    setSessionInvalidatedListener(() => {
      setAuthStatus((prev) => {
        // Persist checkout resume intent before flipping to AuthNavigator.
        if (prev === 'signedIn') {
          const pending: PendingCheckout = { action: 'checkout', storeId: selectedStoreId };
          setPendingCheckout(pending);
          void savePendingCheckout(pending);
        }
        return 'signedOut';
      });
      setUser(null);
    });
    return () => setSessionInvalidatedListener(null);
  }, [selectedStoreId]);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const product = productById[item.productId] ?? products.find((entry) => entry.id === item.productId);
        return sum + (product?.price ?? 0) * item.quantity;
      }, 0),
    [cart, productById, products],
  );

  const discount = activePromo?.discount ?? quote?.discount ?? 0;
  const total = quote ? quote.total : Math.max(0, subtotal - discount);

  useEffect(() => {
    if (authStatus !== 'signedIn' || catalogStatus !== 'ready' || cart.length === 0) {
      if (authStatus !== 'signedIn') setQuote(null);
      if (cart.length === 0) {
        setQuote(null);
        setQuoteError('');
        setCheckoutPlan(null);
      }
      return;
    }
    if (selectedDeliveryId !== 'pickup' && !selectedAddressId) {
      setQuote(null);
      setCheckoutPlan(null);
      setQuoteError('Add a delivery address to see charges');
      return;
    }
    const lines = cart
      .map((item) => ({
        product: productById[item.productId] ?? products.find((entry) => entry.id === item.productId),
        quantity: item.quantity,
      }))
      .filter((line): line is { product: Product; quantity: number } => Boolean(line.product?.storeId));
    if (lines.length !== cart.length) {
      void hydrateCartProducts(cart);
      setQuote(null);
      setCheckoutPlan(null);
      setQuoteError(
        'Some cart items are still loading. Prices will refresh when product details are available.',
      );
      return;
    }

    let cancel = false;
    void planCheckout({
      deliveryType: selectedDeliveryId,
      promoCode: activePromo?.code,
      prescriptionNumber: prescriptionNumber || undefined,
      addressId: selectedDeliveryId === 'pickup' ? undefined : selectedAddressId || undefined,
      items: lines.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
    })
      .then((plan) => {
        if (cancel) return;
        setCheckoutPlan(plan);
        const first = plan.stores[0];
        if (!first) {
          setQuote(null);
          return;
        }
        const needsRx = lines.some((line) => Boolean(line.product.rxRequired));
        setQuote({
          productSubtotal: plan.stores.reduce((sum, row) => sum + row.productSubtotal, 0),
          deliveryCharge: plan.stores.reduce((sum, row) => sum + row.deliveryCharge, 0),
          serviceCharge: plan.stores.reduce((sum, row) => sum + row.serviceCharge, 0),
          bfpCharge: plan.stores.reduce((sum, row) => sum + row.bfpCharge, 0),
          discount: plan.stores.reduce((sum, row) => sum + row.discount, 0),
          total: plan.combinedTotal,
          etaMinutes: first.etaMinutes,
          storeName: plan.stores.map((row) => row.storeName).join(' + '),
          requiresPrescription: needsRx,
        } as ChargeQuote);
        setQuoteError(
          needsRx && !prescriptionNumber
            ? 'A verified prescription is required for one or more medicines in your cart.'
            : plan.split
              ? plan.message ?? ''
              : '',
        );
        if (!plan.split) setConfirmSplit(false);
      })
      .catch((error: unknown) => {
        if (!cancel) {
          setQuote(null);
          setCheckoutPlan(null);
          setQuoteError(error instanceof Error ? error.message : 'Could not calculate charges');
        }
      });
    return () => {
      cancel = true;
    };
  }, [
    cart,
    products,
    productById,
    hydrateCartProducts,
    selectedDeliveryId,
    selectedAddressId,
    catalogStatus,
    activePromo,
    prescriptionNumber,
    authStatus,
  ]);

  const addToCart = useCallback(
    (productId: string, quantity = 1) => {
      const product =
        productByIdRef.current[productId] ?? products.find((entry) => entry.id === productId);
      if (!product?.inStock) return;
      rememberProducts([product]);
      setCart((prev) => {
        const existing = prev.find((item) => item.productId === productId);
        if (existing) {
          return prev.map((item) =>
            item.productId === productId ? { ...item, quantity: item.quantity + quantity } : item,
          );
        }
        return [...prev, { productId, quantity }];
      });
    },
    [products, rememberProducts],
  );

  const addProductToCart = useCallback(
    (product: Product, quantity = 1) => {
      if (!product.inStock) return;
      rememberProducts([product]);
      setCart((prev) => {
        const existing = prev.find((item) => item.productId === product.id);
        if (existing) {
          return prev.map((item) =>
            item.productId === product.id ? { ...item, quantity: item.quantity + quantity } : item,
          );
        }
        return [...prev, { productId: product.id, quantity }];
      });
    },
    [rememberProducts],
  );

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setCart((prev) => {
      if (quantity <= 0) return prev.filter((item) => item.productId !== productId);
      const existing = prev.find((item) => item.productId === productId);
      if (!existing) return [...prev, { productId, quantity }];
      return prev.map((item) => (item.productId === productId ? { ...item, quantity } : item));
    });
  }, []);

  const refreshFavorites = useCallback(async () => {
    setFavoritesStatus('loading');
    setFavoritesError('');
    try {
      const payload = await loadMyFavorites();
      const ids = payload.productIds ?? [];
      setFavorites(ids);
      setFavoritesStatus('ready');
      return ids;
    } catch (error: unknown) {
      setFavoritesStatus('error');
      setFavoritesError(error instanceof Error ? error.message : 'Could not load favorites');
      throw error;
    }
  }, []);

  const toggleFavorite = useCallback(async (productId: string) => {
    const wasFavorite = favorites.includes(productId);
    setFavorites((prev) =>
      wasFavorite ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
    try {
      if (wasFavorite) {
        await removeFavorite(productId);
      } else {
        await addFavorite(productId);
      }
      setFavoritesStatus('ready');
      setFavoritesError('');
    } catch (error: unknown) {
      setFavorites((prev) =>
        wasFavorite
          ? prev.includes(productId)
            ? prev
            : [...prev, productId]
          : prev.filter((id) => id !== productId),
      );
      setFavoritesStatus('error');
      setFavoritesError(error instanceof Error ? error.message : 'Could not update favorites');
      throw error;
    }
  }, [favorites]);

  const applyPromo = useCallback(async (code: string) => {
    try {
      const promo = await validatePromo(code);
      setActivePromo(promo);
      return true;
    } catch {
      setActivePromo(null);
      return false;
    }
  }, []);

  const clearPromo = useCallback(() => setActivePromo(null), []);

  const refreshAddresses = useCallback(async () => {
    const nextAddresses = (await loadMyAddresses()).filter(
      (item) => !isPlaceholderAddressId(item.id),
    );
    setAddresses(nextAddresses);
    setSelectedAddressId((prev) =>
      nextAddresses.some((item) => item.id === prev) ? prev : nextAddresses[0]?.id ?? '',
    );
    return nextAddresses;
  }, []);

  const addAddress = useCallback(async (input: AddressInput) => {
    const created = await createAddress(input);
    const nextAddresses = await loadMyAddresses().catch(() => [created]);
    setAddresses(nextAddresses.length ? nextAddresses : [created]);
    setSelectedAddressId(created.id);
    return created;
  }, []);

  const editAddress = useCallback(async (id: string, input: Partial<AddressInput>) => {
    const updated = await updateAddress(id, input);
    const nextAddresses = await loadMyAddresses().catch(() => {
      setAddresses((prev) => prev.map((item) => (item.id === id ? updated : item)));
      return [updated];
    });
    setAddresses(nextAddresses.length ? nextAddresses : [updated]);
    if (updated.isDefault) setSelectedAddressId(updated.id);
    return updated;
  }, []);

  const setDefaultAddress = useCallback(
    async (id: string) => editAddress(id, { isDefault: true }),
    [editAddress],
  );

  const removeAddress = useCallback(async (id: string) => {
    await deleteAddress(id);
    setAddresses((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setSelectedAddressId((selected) => (selected === id ? next[0]?.id ?? '' : selected));
      return next;
    });
  }, []);

  const replaceCart = useCallback((items: CartItem[]) => {
    setCart(items);
  }, []);

  const refreshNearbyStores = useCallback(async () => {
    const address = addresses.find((item) => item.id === selectedAddressId);
    if (!address || selectedDeliveryId === 'pickup') {
      setNearbyStores([]);
      setNearbyMessage(null);
      setNearbyLoading(false);
      return;
    }
    const requestId = ++nearbyRequestId.current;
    setNearbyLoading(true);
    setNearbyMessage(null);
    const skus = cart
      .map((item) => {
        const product =
          productByIdRef.current[item.productId] ??
          products.find((entry) => entry.id === item.productId);
        return product?.sku ? { sku: product.sku, quantity: item.quantity } : null;
      })
      .filter((row): row is { sku: string; quantity: number } => Boolean(row));
    try {
      const result = await loadNearbyStores({
        address,
        deliveryType: selectedDeliveryId,
        skus,
      });
      if (requestId !== nearbyRequestId.current) return;
      setNearbyStores(result.stores);
      setNearbyMessage(result.message);
    } catch (error) {
      if (requestId !== nearbyRequestId.current) return;
      setNearbyStores([]);
      const detail = error instanceof Error ? error.message : '';
      setNearbyMessage(
        detail && !/timeout|network request failed/i.test(detail)
          ? detail
          : 'Could not check delivery coverage. Try again.',
      );
    } finally {
      if (requestId === nearbyRequestId.current) {
        setNearbyLoading(false);
      }
    }
  }, [addresses, selectedAddressId, selectedDeliveryId, cart, products]);

  const refreshCheckoutPlan = useCallback(async () => {
    if (authStatus !== 'signedIn' || cart.length === 0) {
      setCheckoutPlan(null);
      return;
    }
    let planItems = cart.map((item) => ({ productId: item.productId, quantity: item.quantity }));
    const nearbySelection = selectedStoreId
      ? nearbyStores.find((store) => store.id === selectedStoreId)
      : undefined;
    const forceSingleStore = Boolean(selectedStoreId) && (!nearbySelection || nearbySelection.canFulfillAll);
    if (selectedStoreId && forceSingleStore) {
      const { remapped } = await selectStoreForCheckout(selectedStoreId);
      planItems = remapped.map((item) => ({ productId: item.productId, quantity: item.quantity }));
      if (!planItems.length) {
        setCheckoutPlan(null);
        throw new Error('Selected pharmacy cannot fulfill the items in your cart');
      }
    }
    const plan = await planCheckout({
      deliveryType: selectedDeliveryId,
      items: planItems,
      promoCode: activePromo?.code,
      prescriptionNumber: prescriptionNumber || undefined,
      addressId: selectedDeliveryId === 'pickup' ? undefined : selectedAddressId || undefined,
    });
    setCheckoutPlan(plan);
    if (!plan.split) setConfirmSplit(false);
  }, [
    authStatus,
    cart,
    selectedDeliveryId,
    selectedAddressId,
    activePromo?.code,
    prescriptionNumber,
    selectedStoreId,
    selectStoreForCheckout,
    nearbyStores,
  ]);

  const beginCheckout = useCallback(() => {
    if (authStatus === 'signedIn' && hasCustomerSession() && user) {
      return 'checkout' as const;
    }
    // Always persist pending before auth handoff so CheckoutResume can reopen checkout.
    const pending: PendingCheckout = { action: 'checkout', storeId: selectedStoreId };
    setPendingCheckout(pending);
    void savePendingCheckout(pending);
    return 'auth' as const;
  }, [authStatus, selectedStoreId, user]);

  const clearPendingCheckout = useCallback(() => {
    setPendingCheckout(null);
    void savePendingCheckout(null);
  }, []);

  const placeOrder = useCallback(async (cardDetails?: {
    cardholderName: string;
    cardNumber: string;
    expiry: string;
    cvv: string;
  }) => {
    if (placeOrderInFlightRef.current) {
      throw new Error('Order already in progress. Please wait.');
    }
    placeOrderInFlightRef.current = true;
    try {
      if (authStatus !== 'signedIn' || !hasCustomerSession()) {
        throw new Error('Sign in to place this order');
      }
      // Remap onto the selected pharmacy only for single-store intent (canFulfillAll / no nearby list).
      // Partial-coverage nearby picks keep multi-store productIds so plan/checkout can split.
      let workingProducts = products;
      let workingCart = cart;
      const nearbySelection = selectedStoreId
        ? nearbyStores.find((store) => store.id === selectedStoreId)
        : undefined;
      const forceSingleStore = Boolean(selectedStoreId) && (!nearbySelection || nearbySelection.canFulfillAll);
      if (selectedStoreId && forceSingleStore) {
        const selected = await selectStoreForCheckout(selectedStoreId);
        workingCart = selected.remapped;
        workingProducts = selected.products;
        if (!workingCart.length) {
          throw new Error('Selected pharmacy cannot fulfill the items in your cart');
        }
      }

      const lines = workingCart
        .map((item) => ({
          product:
            workingProducts.find((entry) => entry.id === item.productId) ??
            productByIdRef.current[item.productId],
          quantity: item.quantity,
        }))
        .filter((line): line is { product: Product; quantity: number } => Boolean(line.product?.storeId));
      if (lines.length === 0) throw new Error('Cart is empty');
      if (
        forceSingleStore &&
        selectedStoreId &&
        lines.some((line) => line.product.storeId !== selectedStoreId)
      ) {
        throw new Error('Cart still references another pharmacy. Reselect the nearby store and try again.');
      }
      if (lines.some((line) => Boolean(line.product.rxRequired)) && !prescriptionNumber?.trim()) {
        throw new Error('Upload and verify a prescription before ordering prescription medicines');
      }

      const payment = paymentMethods.find((method) => method.id === selectedPaymentId);
      if (!payment) {
        throw new Error('Select a payment method');
      }
      const address = addresses.find((item) => item.id === selectedAddressId);
      const isPickup = selectedDeliveryId === 'pickup';
      const isPlaceholderAddress = !address || isPlaceholderAddressId(address.id);
      if (!isPickup && (!selectedAddressId || isPlaceholderAddress)) {
        throw new Error('Add a real delivery address before placing a delivery order. Pickup orders are not assigned to riders.');
      }
      if (!isPickup && !address) {
        throw new Error('Selected delivery address was not found');
      }
      if (!isPickup && address) {
        const pinCheck = validateCheckoutCityMatchesPin(normalizeCheckoutAddressCoords(address));
        if (!pinCheck.ok) {
          throw new Error(pinCheck.message);
        }
      }
      const paymentLabel = payment.label;
      const wantsCod = isCodPaymentLabel(paymentLabel) || payment.type === 'cod';
      const wantsCard = isSimulatedCardPayment(payment);

      const planItems = lines.map((line) => ({ productId: line.product.id, quantity: line.quantity }));
      const plan = await planCheckout({
        deliveryType: selectedDeliveryId,
        items: planItems,
        promoCode: activePromo?.code,
        prescriptionNumber: prescriptionNumber || undefined,
        addressId: isPickup ? undefined : selectedAddressId || undefined,
      });
      setCheckoutPlan(plan);
      // Never auto-confirm a newly discovered split — surface the checkbox first.
      if (plan.split && !confirmSplit) {
        throw new Error(plan.message || 'Confirm the multi-store split before placing orders');
      }
      if (
        forceSingleStore &&
        selectedStoreId &&
        plan.stores.length === 1 &&
        plan.stores[0]?.storeId !== selectedStoreId
      ) {
        throw new Error('Checkout plan did not use the selected pharmacy. Try again.');
      }
      const chargeTotal = plan.combinedTotal;
      if (!plan.stores.length) {
        throw new Error(quoteError || 'Wait for delivery charges to finish calculating before placing the order');
      }

      let paymentTransactionId: string | undefined;
      let paymentStatus: 'paid' | 'unpaid' | undefined;
      let transactionId: string | null = null;

      if (wantsCod) {
        paymentStatus = 'unpaid';
        pendingCardPaymentRef.current = null;
      } else if (wantsCard) {
        if (!cardDetails) {
          throw new Error('Enter card name and card details to continue');
        }
        const name = cardDetails.cardholderName.trim();
        const pan = cardDetails.cardNumber.replace(/\D/g, '');
        const expiry = cardDetails.expiry.trim();
        const cvv = cardDetails.cvv.replace(/\D/g, '');
        if (name.length < 2 || pan.length < 13 || !/^\d{2}\/\d{2}$/.test(expiry) || cvv.length < 3) {
          throw new Error('Enter a valid cardholder name, card number, expiry (MM/YY), and CVV');
        }
        const method = cardMethodFromPayment(payment);
        const fingerprint = buildCardPaymentFingerprint({
          amount: chargeTotal,
          method,
          cardholderName: name,
          cardNumber: pan,
          expiry,
        });
        const reuse = shouldReusePendingCardPayment(
          pendingCardPaymentRef.current,
          fingerprint,
          chargeTotal,
        );
        const idempotencyKey = reuse
          ? pendingCardPaymentRef.current!.idempotencyKey
          : newCardPaymentIdempotencyKey();
        const paymentResult = await simulateCardPayment({
          amount: chargeTotal,
          method,
          cardholderName: name,
          cardNumber: pan,
          expiry,
          cvv,
          idempotencyKey,
        });
        if (paymentResult.status !== 'succeeded') {
          pendingCardPaymentRef.current = null;
          throw new Error(paymentResult.failureMessage || 'Card payment failed. Try another card or Cash on Delivery.');
        }
        paymentTransactionId = paymentResult.id;
        paymentStatus = 'paid';
        transactionId = paymentResult.transactionId;
        pendingCardPaymentRef.current = {
          fingerprint,
          idempotencyKey,
          paymentTransactionId: paymentResult.id,
          amount: chargeTotal,
        };
      } else {
        throw new Error('Select Cash on Delivery, Debit Card, or Credit Card');
      }

      const recipientName =
        (isPickup ? pickupName.trim() : address?.recipientName?.trim()) || user?.name?.trim() || 'Customer';
      const recipientPhone =
        (isPickup ? pickupPhone.trim() : address?.phone?.trim()) || user?.phone?.trim() || '';
      if (isPickup) {
        const hasName = Boolean(pickupName.trim() || user?.name?.trim());
        const hasPhone = Boolean(pickupPhone.trim() || user?.phone?.trim());
        if (!hasName || !hasPhone) {
          throw new Error('Enter your name and phone for pickup');
        }
      }

      const cartFingerprint = checkoutItemsFingerprint(planItems);
      const fingerprint = `${selectedDeliveryId}|${selectedAddressId}|${selectedPaymentId}|${selectedStoreId || ''}|${cartFingerprint}|${activePromo?.code || ''}|${paymentTransactionId || ''}`;
      if (!checkoutIdempotencyRef.current || !checkoutIdempotencyRef.current.startsWith(`${fingerprint}::`)) {
        checkoutIdempotencyRef.current = `${fingerprint}::chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      }
      const idempotencyKey = checkoutIdempotencyRef.current.split('::')[1]!;

      let placedGroup;
      try {
        placedGroup = await placeCheckout({
          deliveryType: selectedDeliveryId,
          paymentLabel,
          paymentStatus,
          paymentTransactionId,
          items: planItems,
          idempotencyKey,
          confirmSplit: plan.split ? true : undefined,
          promoCode: activePromo?.code,
          prescriptionNumber: prescriptionNumber || undefined,
          addressId: isPickup ? undefined : selectedAddressId || undefined,
          address: isPickup ? undefined : address,
          pickupContact: isPickup ? { recipientName, phone: recipientPhone } : undefined,
          recipientName,
          recipientPhone,
          addressLine: isPickup ? undefined : address?.line,
        });
      } catch (error) {
        // Keep pendingCardPaymentRef so a safe retry reuses the same simulate idempotency key / txn.
        throw error;
      }
      pendingCardPaymentRef.current = null;
      clearPendingCheckout();
      checkoutIdempotencyRef.current = null;

      const primary = placedGroup.orders[0];
      if (!primary) throw new Error('Checkout did not return an order');
      const store = stores.find((item) => item.id === primary.storeId);
      const tracking = mobileConfig.tracking;
      const etaMinutes =
        selectedDeliveryId === 'express'
          ? tracking.expressEtaMinutes
          : selectedDeliveryId === 'pickup'
            ? tracking.pickupEtaMinutes ?? 40
            : tracking.standardEtaMinutes;
      const riderName = primary.riderName ?? null;
      const relatedOrderIds = placedGroup.orders.map((entry) => entry.id).filter(Boolean);
      const order: Order = {
        id: primary.id,
        relatedOrderIds: relatedOrderIds.length > 1 ? relatedOrderIds : undefined,
        total: placedGroup.combinedTotal,
        itemCount: placedGroup.orders.reduce((sum, entry) => sum + entry.itemCount, 0),
        deliveryType: selectedDeliveryId,
        paymentLabel: primary.paymentLabel || paymentLabel,
        paymentStatus: primary.paymentStatus || paymentStatus,
        transactionId: transactionId || primary.transactionId || placedGroup.transactionId || null,
        createdAt: new Date().toISOString(),
        status: 'placed',
        storeName:
          placedGroup.orders.length > 1
            ? placedGroup.orders.map((entry) => entry.storeName).join(' + ')
            : primary.storeName || store?.name,
        storeAddress: store?.address,
        openUntil: store?.openUntil,
        addressLine: isPickup ? store?.address || primary.addressLine : primary.addressLine,
        recipientName: primary.recipientName || recipientName,
        recipientPhone: primary.recipientPhone || recipientPhone,
        // Never invent a rider — only use backend-assigned values.
        riderName,
        riderPhone: primary.riderPhone ?? null,
        waitingForRider: selectedDeliveryId !== 'pickup' && !riderName,
        etaMinutes,
        distanceKm: tracking.defaultDistanceKm,
        productSubtotal:
          placedGroup.orders.reduce((sum, entry) => sum + (entry.productSubtotal ?? 0), 0) ||
          plan.stores.reduce((sum, entry) => sum + entry.productSubtotal, 0),
        deliveryCharge:
          placedGroup.orders.reduce((sum, entry) => sum + (entry.deliveryCharge ?? 0), 0) ||
          plan.stores.reduce((sum, entry) => sum + entry.deliveryCharge, 0),
        serviceCharge:
          placedGroup.orders.reduce((sum, entry) => sum + (entry.serviceCharge ?? 0), 0) ||
          plan.stores.reduce((sum, entry) => sum + entry.serviceCharge, 0),
        bfpCharge:
          placedGroup.orders.reduce((sum, entry) => sum + (entry.bfpCharge ?? 0), 0) ||
          plan.stores.reduce((sum, entry) => sum + entry.bfpCharge, 0),
        discount:
          placedGroup.orders.reduce((sum, entry) => sum + (entry.discount ?? 0), 0) ||
          plan.stores.reduce((sum, entry) => sum + entry.discount, 0),
        steps:
          selectedDeliveryId === 'pickup'
            ? [
                { id: 'confirmed', title: 'Order confirmed', timeLabel: 'Just now', completed: true },
                { id: 'packed', title: 'Preparing for pickup', timeLabel: '—', completed: false },
                { id: 'ready', title: 'Ready for pickup', timeLabel: '—', completed: false },
                { id: 'collected', title: 'Collected', timeLabel: '—', completed: false },
              ]
            : [
                { id: 'confirmed', title: 'Order confirmed', timeLabel: 'Just now', completed: true },
                {
                  id: 'packed',
                  title: riderName ? 'Rider assigned' : 'Waiting for rider assignment',
                  timeLabel: riderName ? 'Just now' : '—',
                  completed: Boolean(riderName),
                },
                { id: 'on_way', title: 'On the way', timeLabel: '—', completed: false },
                { id: 'delivered', title: 'Delivered', timeLabel: '—', completed: false },
              ],
      };
      setLastOrder(order);
      setOrderCount((count) => count + 1);
      setCart([]);
      void clearPersistedCart();
      setActivePromo(null);
      setCheckoutPlan(null);
      setConfirmSplit(false);
      return order;
    } finally {
      placeOrderInFlightRef.current = false;
    }
  }, [
    authStatus,
    cart,
    products,
    selectedAddressId,
    selectedDeliveryId,
    selectedPaymentId,
    activePromo,
    addresses,
    paymentMethods,
    mobileConfig.tracking,
    prescriptionNumber,
    stores,
    quoteError,
    confirmSplit,
    pickupName,
    pickupPhone,
    user,
    clearPendingCheckout,
    selectedStoreId,
    selectStoreForCheckout,
    nearbyStores,
  ]);

  const updateLastOrderProgress = useCallback((distanceKm: number, etaMinutes: number, completedSteps: number) => {
    setLastOrder((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        distanceKm,
        etaMinutes,
        steps: prev.steps.map((step, index) => ({ ...step, completed: index < completedSteps })),
      };
    });
  }, []);

  const isAuthenticated = authStatus === 'signedIn' && Boolean(user) && hasCustomerSession();

  const value = useMemo(
    () => ({
      authStatus,
      isAuthenticated,
      signIn,
      signUp,
      completeEmailVerification,
      signOut,
      products,
      stores,
      selectedStoreId,
      selectedStore,
      setSelectedStoreId,
      selectStoreForCheckout,
      preferCheckoutStoreId,
      catalogStatus,
      catalogError,
      user,
      orderCount,
      quote,
      cart,
      favorites,
      favoritesStatus,
      favoritesError,
      promoApplied,
      activePromo,
      mobileConfig,
      addresses,
      deliveryOptions,
      paymentMethods,
      selectedAddressId,
      selectedDeliveryId,
      selectedPaymentId,
      prescriptionNumber,
      quoteError,
      lastOrder,
      unreadNotificationCount,
      refreshUnreadNotifications,
      currencyCode,
      cartCount,
      subtotal,
      discount,
      total,
      storeSwitchMessage,
      pendingCheckout,
      beginCheckout,
      clearPendingCheckout,
      nearbyStores,
      nearbyMessage,
      nearbyLoading,
      nearbyStatus,
      refreshNearbyStores,
      checkoutPlan,
      refreshCheckoutPlan,
      confirmSplit,
      setConfirmSplit,
      pickupName,
      pickupPhone,
      setPickupName,
      setPickupPhone,
      getProduct,
      rememberProducts,
      refreshCatalog,
      addToCart,
      addProductToCart,
      removeFromCart,
      setQuantity,
      refreshFavorites,
      toggleFavorite,
      applyPromo,
      clearPromo,
      setSelectedAddressId,
      setSelectedDeliveryId,
      setSelectedPaymentId,
      setPrescriptionNumber,
      replaceCart,
      refreshAddresses,
      addAddress,
      editAddress,
      removeAddress,
      setDefaultAddress,
      placeOrder,
      updateLastOrderProgress,
    }),
    [
      authStatus,
      isAuthenticated,
      signIn,
      signUp,
      completeEmailVerification,
      signOut,
      products,
      stores,
      selectedStoreId,
      selectedStore,
      setSelectedStoreId,
      selectStoreForCheckout,
      preferCheckoutStoreId,
      catalogStatus,
      catalogError,
      user,
      orderCount,
      quote,
      cart,
      favorites,
      favoritesStatus,
      favoritesError,
      promoApplied,
      activePromo,
      mobileConfig,
      addresses,
      deliveryOptions,
      paymentMethods,
      selectedAddressId,
      selectedDeliveryId,
      selectedPaymentId,
      prescriptionNumber,
      quoteError,
      lastOrder,
      unreadNotificationCount,
      refreshUnreadNotifications,
      currencyCode,
      cartCount,
      subtotal,
      discount,
      total,
      storeSwitchMessage,
      pendingCheckout,
      beginCheckout,
      clearPendingCheckout,
      nearbyStores,
      nearbyMessage,
      nearbyLoading,
      nearbyStatus,
      refreshNearbyStores,
      checkoutPlan,
      refreshCheckoutPlan,
      confirmSplit,
      pickupName,
      pickupPhone,
      getProduct,
      rememberProducts,
      refreshCatalog,
      addToCart,
      addProductToCart,
      removeFromCart,
      setQuantity,
      refreshFavorites,
      toggleFavorite,
      applyPromo,
      clearPromo,
      replaceCart,
      refreshAddresses,
      addAddress,
      editAddress,
      removeAddress,
      setDefaultAddress,
      placeOrder,
      updateLastOrderProgress,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
