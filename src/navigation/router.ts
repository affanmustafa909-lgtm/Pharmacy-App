import {
  CommonActions,
  StackActions,
  createNavigationContainerRef,
} from '@react-navigation/native';

import type { RootStackParamList, TabParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

type Target =
  | { kind: 'tab'; screen: keyof TabParamList }
  | {
      kind: 'stack';
      name: Exclude<keyof RootStackParamList, 'Tabs'>;
      params?: RootStackParamList[Exclude<keyof RootStackParamList, 'Tabs'>];
    };

function parse(path: string): Target {
  const [clean, queryString = ''] = path.split('?');
  const query = new URLSearchParams(queryString);
  const familyContext = () => ({
    familyMemberId: query.get('familyMemberId') || undefined,
    familyMemberName: query.get('familyMemberName') || undefined,
    canViewHealth: query.get('canViewHealth') === '1',
    canManageMedications: query.get('canManageMedications') === '1',
    canManageReminders: query.get('canManageReminders') === '1',
    canViewPrescriptions: query.get('canViewPrescriptions') === '1',
    isCaregiver: query.get('isCaregiver') === '1',
  });
  const product = clean.match(/^\/product\/([^/]+)/);
  if (product) {
    return { kind: 'stack', name: 'Product', params: { id: product[1] } };
  }
  const writeProductReview = clean.match(/^\/reviews\/write-product\/([^/]+)$/);
  if (writeProductReview) {
    return {
      kind: 'stack',
      name: 'WriteProductReview',
      params: {
        orderItemId: decodeURIComponent(writeProductReview[1]),
        orderNumber: query.get('orderNumber') || '',
        productId: query.get('productId') || undefined,
        productName: query.get('productName') || 'Product',
        productImageUrl: query.get('productImageUrl') || undefined,
        quantity: query.get('quantity') ? Number(query.get('quantity')) : undefined,
        reviewId: query.get('reviewId') || undefined,
        initialRating: query.get('initialRating') ? Number(query.get('initialRating')) : undefined,
        initialComment: query.get('initialComment') || undefined,
        initialPhotos: query.get('initialPhotos') || undefined,
      },
    };
  }
  const writeReview = clean.match(/^\/reviews\/write(?:\/([^/]+))?$/);
  if (writeReview) {
    const fromPath = writeReview[1] ? decodeURIComponent(writeReview[1]) : '';
    const orderNumber = fromPath || query.get('orderNumber') || '';
    const storeName = query.get('storeName') || undefined;
    return {
      kind: 'stack',
      name: 'WriteReview',
      params: { orderNumber, storeName: storeName || undefined },
    };
  }
  if (clean === '/reviews' || clean === '/my-reviews') {
    return { kind: 'stack', name: 'MyReviews' };
  }
  if (clean === '/' || clean === '/(tabs)' || clean === '/(tabs)/index') {
    return { kind: 'tab', screen: 'index' };
  }
  if (clean === '/(tabs)/cart' || clean === '/cart') {
    return { kind: 'tab', screen: 'cart' };
  }
  if (clean === '/(tabs)/ai' || clean === '/ai') {
    return { kind: 'tab', screen: 'ai' };
  }
  if (clean === '/(tabs)/profile' || clean === '/profile') {
    return { kind: 'tab', screen: 'profile' };
  }
  if (clean === '/scan') return { kind: 'stack', name: 'Scan' };
  if (clean === '/scan-history') return { kind: 'stack', name: 'ScanHistory' };
  if (clean === '/family') return { kind: 'stack', name: 'Family' };
  if (clean === '/medicine-safety') return { kind: 'stack', name: 'MedicineSafety', params: familyContext() };
  if (clean === '/medicine-cabinet') return { kind: 'stack', name: 'MedicineCabinet' };
  if (clean === '/search') return { kind: 'stack', name: 'Search' };
  if (clean === '/checkout') return { kind: 'stack', name: 'Checkout' };
  if (clean === '/order-success') return { kind: 'stack', name: 'OrderSuccess' };
  if (clean === '/track-order') {
    const orderNumber = query.get('orderNumber') || undefined;
    const orderId = query.get('orderId') || undefined;
    return {
      kind: 'stack',
      name: 'TrackOrder',
      params: orderNumber || orderId ? { orderNumber, orderId } : undefined,
    };
  }
  if (clean === '/receipt') {
    const orderId = query.get('orderId') || query.get('orderNumber') || '';
    return { kind: 'stack', name: 'Receipt', params: { orderId } };
  }
  if (clean === '/edit-profile') return { kind: 'stack', name: 'EditProfile' };
  if (clean === '/account-settings') {
    return { kind: 'stack', name: 'AccountSettings' };
  }
  if (clean === '/order-chat') {
    const orderNumber = query.get('orderNumber') || '';
    return { kind: 'stack', name: 'OrderChat', params: { orderNumber } };
  }
  if (clean === '/pharmacies') return { kind: 'stack', name: 'Pharmacies' };
  const storeDetail = clean.match(/^\/(?:pharmacies|store)\/([^/]+)$/);
  if (storeDetail) {
    return {
      kind: 'stack',
      name: 'StoreDetail',
      params: { storeId: decodeURIComponent(storeDetail[1]) },
    };
  }
  if (clean === '/reminders') return { kind: 'stack', name: 'Reminders', params: familyContext() };
  if (clean === '/subscriptions') return { kind: 'stack', name: 'Subscriptions' };
  if (clean === '/subscriptions/new') return { kind: 'stack', name: 'SubscriptionForm' };
  const subscriptionEdit = clean.match(/^\/subscriptions\/([^/]+)\/edit$/);
  if (subscriptionEdit) {
    return {
      kind: 'stack',
      name: 'SubscriptionForm',
      params: { id: decodeURIComponent(subscriptionEdit[1]) },
    };
  }
  const subscriptionDetail = clean.match(/^\/subscriptions\/([^/]+)$/);
  if (subscriptionDetail) {
    return {
      kind: 'stack',
      name: 'SubscriptionDetail',
      params: { id: decodeURIComponent(subscriptionDetail[1]) },
    };
  }
  if (clean === '/addresses/map' || clean.startsWith('/addresses/map/')) {
    const latitude = query.get('latitude');
    const longitude = query.get('longitude');
    return {
      kind: 'stack',
      name: 'AddressMap',
      params: {
        latitude: latitude != null && latitude !== '' ? Number(latitude) : undefined,
        longitude: longitude != null && longitude !== '' ? Number(longitude) : undefined,
      },
    };
  }
  if (clean === '/addresses') {
    const fromMap = query.get('fromMap') || undefined;
    const completeId = query.get('completeId') || undefined;
    const returnTo = query.get('returnTo') === 'Checkout' ? ('Checkout' as const) : undefined;
    if (!fromMap && !completeId && !returnTo) return { kind: 'stack', name: 'Addresses' };
    return {
      kind: 'stack',
      name: 'Addresses',
      params: {
        fromMap,
        completeId,
        returnTo,
        latitude: query.get('latitude') || undefined,
        longitude: query.get('longitude') || undefined,
        street: query.get('street') || undefined,
        subCity: query.get('subCity') || undefined,
        city: query.get('city') || undefined,
        state: query.get('state') || undefined,
        country: query.get('country') || undefined,
        postalCode: query.get('postalCode') || undefined,
        line: query.get('line') || undefined,
      },
    };
  }
  if (clean === '/prescriptions') return { kind: 'stack', name: 'Prescriptions', params: familyContext() };
  if (clean === '/notifications') return { kind: 'stack', name: 'Notifications' };
  if (clean === '/notification-settings') return { kind: 'stack', name: 'NotificationSettings' };
  if (clean === '/orders') return { kind: 'stack', name: 'Orders' };
  if (clean === '/favorites') return { kind: 'stack', name: 'Favorites' };
  const reorder = clean.match(/^\/reorder(?:\/([^/]+))?$/);
  if (reorder || clean === '/reorder') {
    const fromPath = reorder?.[1] ? decodeURIComponent(reorder[1]) : '';
    const orderNumber = fromPath || query.get('orderNumber') || '';
    const sku = query.get('sku') || undefined;
    return {
      kind: 'stack',
      name: 'Reorder',
      params: { orderNumber, sku: sku || undefined },
    };
  }
  if (clean === '/pharmacist-chat' || clean === '/messages') {
    const storeId = query.get('storeId') || undefined;
    const storeName = query.get('storeName') || undefined;
    return {
      kind: 'stack',
      name: 'PharmacistChat',
      params: storeId || storeName ? { storeId, storeName } : undefined,
    };
  }
  if (clean === '/sign-in' || clean === '/login' || clean === '/auth') {
    const returnTo = query.get('returnTo') === 'Checkout' ? ('Checkout' as const) : undefined;
    return {
      kind: 'stack',
      name: 'SignIn',
      params: returnTo ? { returnTo } : undefined,
    };
  }
  if (clean === '/sign-up' || clean === '/register') {
    const returnTo = query.get('returnTo') === 'Checkout' ? ('Checkout' as const) : undefined;
    return {
      kind: 'stack',
      name: 'SignUp',
      params: returnTo ? { returnTo } : undefined,
    };
  }
  if (clean === '/forgot-password' || clean === '/auth/forgot') {
    const email = query.get('email') || undefined;
    return { kind: 'stack', name: 'ForgotPassword', params: email ? { email } : undefined };
  }
  return { kind: 'tab', screen: 'index' };
}

function run(path: string, mode: 'push' | 'replace') {
  if (!navigationRef.isReady()) return;
  const target = parse(path);

  if (target.kind === 'tab') {
    if (mode === 'replace') {
      navigationRef.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: 'Tabs', params: { screen: target.screen } }],
        }),
      );
      return;
    }
    navigationRef.navigate('Tabs', { screen: target.screen });
    return;
  }

  if (mode === 'replace') {
    navigationRef.dispatch(StackActions.replace(target.name, target.params));
    return;
  }
  navigationRef.dispatch(StackActions.push(target.name, target.params));
}

function fallbackHome() {
  if (!navigationRef.isReady()) return;
  const root = navigationRef.getRootState();
  const names = root?.routeNames ?? [];
  if (names.includes('Tabs')) {
    navigationRef.dispatch(
      CommonActions.navigate({
        name: 'Tabs',
        params: { screen: 'index' },
      }),
    );
    return;
  }
  if (names.includes('SignIn')) {
    navigationRef.dispatch(CommonActions.navigate({ name: 'SignIn' as never }));
  }
}

export const router = {
  push(path: string) {
    run(path, 'push');
  },
  replace(path: string) {
    run(path, 'replace');
  },
  back() {
    if (!navigationRef.isReady()) return;
    if (navigationRef.canGoBack()) {
      navigationRef.dispatch(StackActions.pop(1));
      return;
    }
    // Deep links / replace flows can leave a screen with no stack history.
    fallbackHome();
  },
  /** Leave stack screens (product/search) and open the cart tab without resetting the whole app. */
  toCart() {
    if (!navigationRef.isReady()) return;
    navigationRef.dispatch(
      CommonActions.navigate({
        name: 'Tabs',
        params: { screen: 'cart' },
      }),
    );
  },
};


