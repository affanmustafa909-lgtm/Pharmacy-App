import type {
  Address,
  ChatMessage,
  DeliveryOption,
  MobileConfig,
  PaymentMethod,
} from '../types';

/** Local fallbacks only. Live copy comes from `/catalog/mobile-config` and addresses from `/addresses/mine`. */

export const DEFAULT_MOBILE_CONFIG: MobileConfig = {
  heroLight: 'Find Your',
  heroBold: 'Medicines Fast',
  quickActions: [
    { id: 'upload', label: 'Upload', icon: 'camera-outline', href: '/scan' },
    { id: 'order', label: 'Order', icon: 'bag-outline', href: '/(tabs)/cart' },
    { id: 'pharmacy', label: 'Pharmacy', icon: 'location-outline', href: '/pharmacies' },
    { id: 'reminder', label: 'Reminder', icon: 'time-outline', href: '/reminders' },
    { id: 'rx', label: 'Rx History', icon: 'document-text-outline', href: '/prescriptions' },
    { id: 'favorites', label: 'Favorites', icon: 'heart-outline', href: '/favorites' },
  ],
  deliveryOptions: [
    { id: 'standard', title: 'Standard', eta: '45-60 min', priceLabel: 'From charges' },
    { id: 'express', title: 'Express', eta: '20-30 min', priceLabel: 'From charges', highlighted: true },
    { id: 'pickup', title: 'Store Pickup', eta: 'Ready in 30-45 min', priceLabel: 'Free' },
  ],
  paymentMethods: [
    { id: 'cod', type: 'cod', label: 'Cash on Delivery' },
    { id: 'debit', type: 'debit_card', label: 'Debit Card', detail: 'TEST MODE' },
    { id: 'credit', type: 'credit_card', label: 'Credit Card', detail: 'TEST MODE' },
  ],
  aiMessages: [
    {
      id: 'm1',
      role: 'assistant',
      text: 'Hi — I’m Hera AI. Ask me about medicines, side effects, or what to take for common symptoms.',
    },
    {
      id: 'm2',
      role: 'user',
      text: 'I have a mild headache and fever. What should I take?',
    },
    {
      id: 'm3',
      role: 'assistant',
      text: 'For mild headache and fever, Yakapsule 500mg is commonly recommended: 1 tablet up to 3 times a day for 5 days. Stay hydrated and rest.',
    },
  ],
  healthTips: [
    {
      id: 'hydrate',
      title: 'Stay hydrated',
      body: 'Drink water regularly, especially when taking medicines that need food or fluids.',
      icon: 'water-outline',
    },
    {
      id: 'rx-safety',
      title: 'Rx safety first',
      body: 'Never share prescription medicines. Upload your Rx so a pharmacist can verify it.',
      icon: 'shield-checkmark-outline',
    },
    {
      id: 'reminders',
      title: 'Never miss a dose',
      body: 'Set refill and dose reminders so chronic medicines stay on schedule.',
      icon: 'alarm-outline',
    },
  ],
  tracking: {
    expressEtaMinutes: 25,
    standardEtaMinutes: 45,
    pickupEtaMinutes: 40,
    defaultDistanceKm: 2.4,
  },
};

export const QUICK_ACTIONS = DEFAULT_MOBILE_CONFIG.quickActions;
export const DELIVERY_OPTIONS: DeliveryOption[] = DEFAULT_MOBILE_CONFIG.deliveryOptions;
export const PAYMENT_METHODS: PaymentMethod[] = DEFAULT_MOBILE_CONFIG.paymentMethods;
export const AI_STARTER_MESSAGES: ChatMessage[] = DEFAULT_MOBILE_CONFIG.aiMessages;

/** No seeded demo addresses — signed-in users load from `/addresses/mine` only. */
export const ADDRESSES: Address[] = [];
