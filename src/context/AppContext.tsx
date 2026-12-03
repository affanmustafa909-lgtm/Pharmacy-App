import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  loadNotifications,
  loadProfile,
  loadStores,
  loginCustomer,
  persistCustomerSession,
  placeCustomerOrder,
  quoteOrder,
  registerCustomer,
  removeFavorite,
  restoreCustomerSession,
  simulateCardPayment,
  updateAddress,
  validatePromo,
  type AuthCredentials,
  type ChargeQuote,
  type ProfileUser,
  type RegisterCustomerInput,
} from '../lib/api';
import {
  cardMethodFromPayment,
  isCodPaymentLabel,
  isPlaceholderAddressId,
  isSimulatedCardPayment,
} from '../lib/customerCleanup';
import { clearPersistedCart, loadPersistedCart, persistCart } from '../lib/cartStorage';
import {
  buildCardPaymentFingerprint,
  newCardPaymentIdempotencyKey,
  shouldReusePendingCardPayment,
  type PendingCardPayment,
} from '../lib/paymentRetry';
import type {
  Address,
  AddressInput,
  CartItem,
  DeliveryOption,
  MobileConfig,
  Order,
  PaymentMethod,
  Pharmacy,
  Product,
  PromoInfo,
} from '../types';

export type AuthStatus = 'unknown' | 'signedOut' | 'signedIn';

type AppContextValue = {
  authStatus: AuthStatus;
  /** Derived from a signed-in customer session (remote account-settings compatibility). */
  isAuthenticated: boolean;
  signIn: (input: AuthCredentials) => Promise<void>;
  signUp: (input: RegisterCustomerInput) => Promise<void>;
  signOut: () => Promise<void>;
  products: Product[];
  stores: Pharmacy[];
  selectedStoreId: string | null;
  selectedStore: Pharmacy | null;
  setSelectedStoreId: (id: string) => void;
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
  cartCount: number;
  subtotal: number;
  discount: number;
  total: number;
  storeSwitchMessage: string;
  getProduct: (productId: string) => Product | undefined;
  refreshCatalog: () => Promise<void>;
  addToCart: (productId: string, quantity?: number) => void;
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
  const pendingCardPaymentRef = React.useRef<PendingCardPayment | null>(null);
  const placeOrderInFlightRef = React.useRef(false);
  const [mobileConfig, setMobileConfig] = useState<MobileConfig>(DEFAULT_MOBILE_CONFIG);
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
  const selectedStore = stores.find((store) => store.id === selectedStoreId) ?? null;

  const deliveryOptions = mobileConfig.deliveryOptions?.length
    ? mobileConfig.deliveryOptions
    : FALLBACK_DELIVERY;
  const paymentMethods = mobileConfig.paymentMethods?.length
    ? mobileConfig.paymentMethods
    : FALLBACK_PAYMENTS;
  const promoApplied = Boolean(activePromo);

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
      const firstStoreId = nextStores[0]?.id ?? null;
      setSelectedStoreIdState(firstStoreId);
      // Catalog/network failures must not wipe a valid restored session.
      const nextProducts = await loadCatalog(
        firstStoreId ? { storeId: firstStoreId } : undefined,
      ).catch(() => [] as Product[]);
      setProducts(nextProducts);
      if (!nextProducts.length) {
        setCatalogError('Could not load medicines. Pull to refresh or check your connection.');
      }
      setOrderCount(nextOrders.length);
      setUnreadNotificationCount(notifications.unreadCount ?? 0);
      if (mobile) {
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

  const signUp = useCallback(
    async (input: RegisterCustomerInput) => {
      const session = await registerCustomer(input);
      if (session.user.role !== 'CUSTOMER') {
        await clearCustomerSession();
        setUser(null);
        setAuthStatus('signedOut');
        throw new Error('Use the customer sign-up form for shopper accounts.');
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

  const signOut = useCallback(async () => {
    await clearCustomerSession();
    await clearPersistedCart();
    setAuthStatus('signedOut');
    setUser(null);
    setProducts([]);
    setStores([]);
    setSelectedStoreIdState(null);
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
  }, []);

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

  useEffect(() => {
    let cancelled = false;
    void loadPersistedCart().then((items) => {
      if (!cancelled && items.length) setCart(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void persistCart(cart);
  }, [cart]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && hasCustomerSession()) {
        void refreshUnreadNotifications();
      }
    });
    return () => sub.remove();
  }, [refreshUnreadNotifications]);

  const getProduct = useCallback(
    (productId: string) => products.find((product) => product.id === productId),
    [products],
  );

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
          : nextStores[0]?.id ?? null;
      if (storeId !== selectedStoreId) setSelectedStoreIdState(storeId);
      const nextProducts = await loadCatalog(storeId ? { storeId } : undefined);
      setProducts(nextProducts);
      setOrderCount(nextOrders.length);
      if (mobile) setMobileConfig(mobile.config);
      if (nextAddresses?.length) {
        setAddresses(nextAddresses);
        setSelectedAddressId((prev) =>
          nextAddresses.some((item) => item.id === prev) ? prev : nextAddresses[0].id,
        );
      }
      setCatalogStatus('ready');
      setCatalogError('');
      setCart((prev) =>
        prev.filter((item) => nextProducts.some((product) => product.id === item.productId && product.inStock)),
      );
    } catch (error: unknown) {
      setCatalogStatus('error');
      setCatalogError(error instanceof Error ? error.message : 'Could not refresh medicines');
    }
  }, [selectedStoreId]);

  const setSelectedStoreId = useCallback((id: string) => {
    setSelectedStoreIdState((prevStoreId) => {
      const previousCart = cart;
      const previousProducts = products;
      setActivePromo(null);
      setCatalogStatus('loading');
      setStoreSwitchMessage('');
      void loadCatalog({ storeId: id })
        .then((nextProducts) => {
          setProducts(nextProducts);
          const remapped: CartItem[] = [];
          let dropped = 0;
          for (const item of previousCart) {
            const previous = previousProducts.find((product) => product.id === item.productId);
            if (!previous?.sku) {
              dropped += 1;
              continue;
            }
            const match = nextProducts.find((product) => product.sku === previous.sku && product.inStock);
            if (!match) {
              dropped += 1;
              continue;
            }
            remapped.push({ productId: match.id, quantity: item.quantity });
          }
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
        })
        .catch((error: unknown) => {
          setCatalogStatus('error');
          setCatalogError(error instanceof Error ? error.message : 'Could not load store products');
          if (prevStoreId) setSelectedStoreIdState(prevStoreId);
        });
      return id;
    });
  }, [cart, products]);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const product = products.find((entry) => entry.id === item.productId);
        return sum + (product?.price ?? 0) * item.quantity;
      }, 0),
    [cart, products],
  );

  const discount = activePromo?.discount ?? quote?.discount ?? 0;
  const total = quote ? quote.total : Math.max(0, subtotal - discount);

  useEffect(() => {
    if (catalogStatus !== 'ready' || cart.length === 0) {
      setQuote(null);
      setQuoteError(cart.length === 0 ? '' : quoteError);
      return;
    }
    const lines = cart
      .map((item) => ({ product: products.find((entry) => entry.id === item.productId), quantity: item.quantity }))
      .filter((line): line is { product: Product; quantity: number } => Boolean(line.product?.storeId));
    if (lines.length !== cart.length) return;
    const storeId = lines[0].product.storeId;
    if (!storeId || lines.some((line) => line.product.storeId !== storeId)) {
      setQuote(null);
      return;
    }
    const needsAddress = selectedDeliveryId !== 'pickup';
    if (needsAddress && !selectedAddressId) {
      setQuote(null);
      setQuoteError('Select a saved delivery address');
      return;
    }

    let cancel = false;
    quoteOrder({
      storeId,
      deliveryType: selectedDeliveryId,
      addressId: needsAddress ? selectedAddressId : undefined,
      promoCode: activePromo?.code,
      prescriptionNumber: prescriptionNumber || undefined,
      items: lines.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
    })
      .then((next) => {
        if (!cancel) {
          setQuote(next);
          setQuoteError('');
        }
      })
      .catch((error: unknown) => {
        if (!cancel) {
          setQuote(null);
          setQuoteError(error instanceof Error ? error.message : 'Could not calculate charges');
        }
      });
    return () => {
      cancel = true;
    };
  }, [cart, products, selectedDeliveryId, selectedAddressId, catalogStatus, activePromo, prescriptionNumber]);

  const addToCart = useCallback(
    (productId: string, quantity = 1) => {
      const product = products.find((entry) => entry.id === productId);
      if (!product?.inStock) return;
      setCart((prev) => {
        if (prev.length) {
          const cartStoreId = products.find((entry) => entry.id === prev[0].productId)?.storeId;
          if (cartStoreId && product.storeId && cartStoreId !== product.storeId) {
            return [{ productId, quantity }];
          }
        }
        const existing = prev.find((item) => item.productId === productId);
        if (existing) {
          return prev.map((item) =>
            item.productId === productId ? { ...item, quantity: item.quantity + quantity } : item,
          );
        }
        return [...prev, { productId, quantity }];
      });
    },
    [products],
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
    const lines = cart
      .map((item) => ({ product: products.find((entry) => entry.id === item.productId), quantity: item.quantity }))
      .filter((line): line is { product: Product; quantity: number } => Boolean(line.product?.storeId));
    if (lines.length === 0) throw new Error('Cart is empty');
    const storeId = lines[0].product.storeId;
    if (!storeId || lines.some((line) => line.product.storeId !== storeId)) {
      throw new Error('Checkout one store at a time');
    }
    if (!quote) {
      throw new Error(quoteError || 'Wait for delivery charges to finish calculating before placing the order');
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
    const store = stores.find((item) => item.id === storeId);
    const paymentLabel = payment.label;
    const wantsCod = isCodPaymentLabel(paymentLabel) || payment.type === 'cod';
    const wantsCard = isSimulatedCardPayment(payment);

    let paymentTransactionId: string | undefined;
    let paymentStatus: 'paid' | 'unpaid' | undefined;
    let transactionId: string | null = null;

    if (wantsCod) {
      paymentStatus = 'unpaid';
      pendingCardPaymentRef.current = null;
    } else if (wantsCard) {
      if (!cardDetails) {
        throw new Error('Enter TEST MODE card details to continue');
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
        amount: quote.total,
        method,
        cardholderName: name,
        cardNumber: pan,
        expiry,
      });
      const reuse = shouldReusePendingCardPayment(
        pendingCardPaymentRef.current,
        fingerprint,
        quote.total,
      );
      const idempotencyKey = reuse
        ? pendingCardPaymentRef.current!.idempotencyKey
        : newCardPaymentIdempotencyKey();
      // Backend returns the same txn when the idempotency key is reused (safe retry).
      const paymentResult = await simulateCardPayment({
        amount: quote.total,
        method,
        cardholderName: name,
        cardNumber: pan,
        expiry,
        cvv,
        idempotencyKey,
      });
      if (paymentResult.status !== 'succeeded') {
        pendingCardPaymentRef.current = null;
        throw new Error(paymentResult.failureMessage || 'Card payment failed. Try another test card or Cash on Delivery.');
      }
      paymentTransactionId = paymentResult.id;
      paymentStatus = 'paid';
      transactionId = paymentResult.transactionId;
      pendingCardPaymentRef.current = {
        fingerprint,
        idempotencyKey,
        paymentTransactionId: paymentResult.id,
        amount: quote.total,
      };
    } else {
      throw new Error('Select Cash on Delivery, Debit Card, or Credit Card');
    }

    let placed;
    try {
      placed = await placeCustomerOrder({
        storeId,
        deliveryType: selectedDeliveryId,
        paymentLabel,
        paymentStatus,
        paymentTransactionId,
        addressId: isPickup ? undefined : selectedAddressId,
        addressLine: isPickup ? store?.address ?? '' : address?.line ?? '',
        promoCode: activePromo?.code,
        prescriptionNumber: prescriptionNumber || undefined,
        items: lines.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
      });
    } catch (error) {
      // Keep pendingCardPaymentRef so a safe retry reuses the same simulate idempotency key / txn.
      throw error;
    }
    // Order accepted by server — clear pending payment attempt.
    pendingCardPaymentRef.current = null;
    const tracking = mobileConfig.tracking;
    const etaMinutes =
      selectedDeliveryId === 'express'
        ? tracking.expressEtaMinutes
        : selectedDeliveryId === 'pickup'
          ? tracking.pickupEtaMinutes ?? 40
          : tracking.standardEtaMinutes;
    const order: Order = {
      id: placed.id,
      total: placed.total,
      itemCount: placed.itemCount,
      deliveryType: placed.deliveryType,
      paymentLabel: placed.paymentLabel,
      paymentStatus: placed.paymentStatus,
      transactionId: transactionId || placed.transactionId || null,
      createdAt: placed.createdAt,
      storeName: store?.name,
      storeAddress: store?.address,
      openUntil: store?.openUntil,
      // Never invent a rider — wait for tracking/chat payloads from the backend.
      riderName: null,
      etaMinutes,
      distanceKm: tracking.defaultDistanceKm,
      productSubtotal: placed.productSubtotal,
      deliveryCharge: placed.deliveryCharge,
      serviceCharge: placed.serviceCharge,
      bfpCharge: placed.bfpCharge,
      discount: placed.discount,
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
              { id: 'packed', title: 'Packed at pharmacy', timeLabel: '—', completed: false },
              { id: 'on_way', title: 'On the way', timeLabel: '—', completed: false },
              { id: 'delivered', title: 'Delivered', timeLabel: '—', completed: false },
            ],
    };
    setLastOrder(order);
    setOrderCount((count) => count + 1);
    setCart([]);
    void clearPersistedCart();
    setActivePromo(null);
    return order;
    } finally {
      placeOrderInFlightRef.current = false;
    }
  }, [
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
    quote,
    quoteError,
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
      signOut,
      products,
      stores,
      selectedStoreId,
      selectedStore,
      setSelectedStoreId,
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
      cartCount,
      subtotal,
      discount,
      total,
      storeSwitchMessage,
      getProduct,
      refreshCatalog,
      addToCart,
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
      signOut,
      products,
      stores,
      selectedStoreId,
      selectedStore,
      setSelectedStoreId,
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
      cartCount,
      subtotal,
      discount,
      total,
      storeSwitchMessage,
      getProduct,
      refreshCatalog,
      addToCart,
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
