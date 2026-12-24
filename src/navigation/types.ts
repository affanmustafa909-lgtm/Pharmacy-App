export type TabParamList = {
  index: undefined;
  cart: undefined;
  ai: undefined;
  profile: undefined;
};

export type AuthStackParamList = {
  SignIn: { returnTo?: 'Checkout' } | undefined;
  SignUp: { returnTo?: 'Checkout' } | undefined;
  /** Remote forgot/reset password flow (preserved). */
  ForgotPassword: { email?: string } | undefined;
  VerifyEmail: { email: string; returnTo?: 'Checkout' } | undefined;
};

export type RootStackParamList = {
  Tabs: { screen?: keyof TabParamList } | undefined;
  Scan: undefined;
  ScanHistory: undefined;
  MedicineSafety: undefined;
  Search: undefined;
  Product: { id: string };
  Checkout: undefined;
  OrderSuccess: undefined;
  TrackOrder: { orderNumber?: string; orderId?: string } | undefined;
  OrderChat: { orderNumber: string };
  Pharmacies: undefined;
  StoreDetail: { storeId: string };
  Reminders: undefined;
  Addresses:
    | {
        fromMap?: string;
        latitude?: string;
        longitude?: string;
        street?: string;
        subCity?: string;
        city?: string;
        state?: string;
        country?: string;
        postalCode?: string;
        line?: string;
        completeId?: string;
        returnTo?: 'Checkout';
      }
    | undefined;
  AddressMap: { latitude?: number; longitude?: number } | undefined;
  Prescriptions: undefined;
  Notifications: undefined;
  Orders: undefined;
  Favorites: undefined;
  Reorder: { orderNumber: string; sku?: string };
  MyReviews: undefined;
  WriteReview: { orderNumber: string; storeName?: string; target?: 'store' | 'rider'; riderName?: string };
  WriteProductReview: {
    orderItemId: string;
    orderNumber: string;
    productId?: string;
    productName: string;
    productImageUrl?: string;
    quantity?: number;
    reviewId?: string;
    initialRating?: number;
    initialComment?: string;
    initialPhotos?: string;
  };
  PharmacistChat: { storeId?: string; storeName?: string } | undefined;
  AccountSettings: undefined;
  Receipt: { orderId: string };
  SignIn: undefined;
  SignUp: undefined;
  ForgotPassword: { email?: string } | undefined;
  VerifyEmail: { email: string; returnTo?: 'Checkout' } | undefined;
};
