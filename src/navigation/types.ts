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
};

export type FamilyHealthParams = {
  familyMemberId?: string;
  familyMemberName?: string;
  canViewHealth?: boolean;
  canManageMedications?: boolean;
  canManageReminders?: boolean;
  canViewPrescriptions?: boolean;
  isCaregiver?: boolean;
};

export type RootStackParamList = {
  Tabs: { screen?: keyof TabParamList } | undefined;
  Scan: undefined;
  Family: undefined;
  ScanHistory: undefined;
  MedicineSafety: FamilyHealthParams | undefined;
  MedicineCabinet: undefined;
  Search: undefined;
  Product: { id: string };
  Checkout: undefined;
  OrderSuccess: undefined;
  TrackOrder: { orderNumber?: string; orderId?: string } | undefined;
  OrderChat: { orderNumber: string };
  Pharmacies: undefined;
  StoreDetail: { storeId: string };
  Reminders: FamilyHealthParams | undefined;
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
  Prescriptions: FamilyHealthParams | undefined;
  Notifications: undefined;
  NotificationSettings: undefined;
  Orders: undefined;
  Favorites: undefined;
  Reorder: { orderNumber: string; sku?: string };
  MyReviews: undefined;
  WriteReview: { orderNumber: string; storeName?: string };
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
  EditProfile: undefined;
  Receipt: { orderId: string };
  Subscriptions: undefined;
  SubscriptionForm: { id?: string } | undefined;
  SubscriptionDetail: { id: string };
  SignIn: undefined;
  SignUp: undefined;
  ForgotPassword: { email?: string } | undefined;
};


