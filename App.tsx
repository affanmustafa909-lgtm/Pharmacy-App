import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AiScreen from '@/app/(tabs)/ai';
import CartScreen from '@/app/(tabs)/cart';
import HomeScreen from '@/app/(tabs)/index';
import ProfileScreen from '@/app/(tabs)/profile';
import AccountSettingsScreen from '@/app/account-settings';
import AddressMapScreen from '@/app/address-map';
import AddressesScreen from '@/app/addresses';
import ForgotPasswordScreen from '@/app/auth';
import CheckoutScreen from '@/app/checkout';
import FavoritesScreen from '@/app/favorites';
import NotificationsScreen from '@/app/notifications';
import OrderSuccessScreen from '@/app/order-success';
import OrderChatScreen from '@/app/order-chat';
import MyReviewsScreen from '@/app/my-reviews';
import OrdersScreen from '@/app/orders';
import PharmaciesScreen from '@/app/pharmacies';
import PharmacistChatScreen from '@/app/pharmacist-chat';
import PrescriptionsScreen from '@/app/prescriptions';
import ProductScreen from '@/app/product/[id]';
import ReceiptScreen from '@/app/receipt';
import RemindersScreen from '@/app/reminders';
import ReorderScreen from '@/app/reorder';
import ScanScreen from '@/app/scan';
import SearchScreen from '@/app/search';
import SignInScreen from '@/app/sign-in';
import SignUpScreen from '@/app/sign-up';
import TrackOrderScreen from '@/app/track-order';
import WriteReviewScreen from '@/app/write-review';
import { FloatingTabBar } from '@/components/FloatingTabBar';
import { AppProvider, useApp } from '@/context/AppContext';
import { navigationRef } from '@/navigation/router';
import type {
  AuthStackParamList,
  RootStackParamList,
  TabParamList,
} from '@/navigation/types';
import { colors, typography } from '@/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();

function TabsNavigator() {
  return (
    <Tabs.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" component={HomeScreen} options={{ title: 'Home' }} />
      <Tabs.Screen name="cart" component={CartScreen} options={{ title: 'Cart' }} />
      <Tabs.Screen name="ai" component={AiScreen} options={{ title: 'AI' }} />
      <Tabs.Screen name="profile" component={ProfileScreen} options={{ title: 'Profile' }} />
    </Tabs.Navigator>
  );
}

function AuthNavigator() {
  return (
    <AuthStack.Navigator
      initialRouteName="SignIn"
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'fade',
        animationDuration: 280,
      }}
    >
      <AuthStack.Screen name="SignIn" component={SignInScreen} />
      <AuthStack.Screen
        name="SignUp"
        component={SignUpScreen}
        options={{ animation: 'slide_from_right', animationDuration: 320 }}
      />
      <AuthStack.Screen
        name="ForgotPassword"
        component={ForgotPasswordScreen}
        options={{ animation: 'slide_from_right', animationDuration: 320 }}
      />
    </AuthStack.Navigator>
  );
}

function MainNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
        animationDuration: 320,
        gestureEnabled: true,
        fullScreenGestureEnabled: true,
      }}
    >
      <Stack.Screen name="Tabs" component={TabsNavigator} />
      <Stack.Screen
        name="Scan"
        component={ScanScreen}
        options={{ animation: 'slide_from_bottom', animationDuration: 380 }}
      />
      <Stack.Screen
        name="Search"
        component={SearchScreen}
        options={{ presentation: 'modal', animation: 'fade_from_bottom' }}
      />
      <Stack.Screen
        name="Product"
        component={ProductScreen}
        options={{ animation: 'fade_from_bottom' }}
      />
      <Stack.Screen name="Checkout" component={CheckoutScreen} />
      <Stack.Screen
        name="OrderSuccess"
        component={OrderSuccessScreen}
        options={{ animation: 'fade', animationDuration: 280, gestureEnabled: false }}
      />
      <Stack.Screen
        name="TrackOrder"
        component={TrackOrderScreen}
        options={{ animation: 'slide_from_right', animationDuration: 340 }}
      />
      <Stack.Screen
        name="OrderChat"
        component={OrderChatScreen}
        options={{ animation: 'slide_from_right', animationDuration: 340 }}
      />
      <Stack.Screen name="Pharmacies" component={PharmaciesScreen} />
      <Stack.Screen name="Reminders" component={RemindersScreen} />
      <Stack.Screen name="Prescriptions" component={PrescriptionsScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="Orders" component={OrdersScreen} />
      <Stack.Screen name="Favorites" component={FavoritesScreen} />
      <Stack.Screen name="Reorder" component={ReorderScreen} />
      <Stack.Screen name="MyReviews" component={MyReviewsScreen} />
      <Stack.Screen name="WriteReview" component={WriteReviewScreen} />
      <Stack.Screen name="PharmacistChat" component={PharmacistChatScreen} />
      <Stack.Screen
        name="Addresses"
        component={AddressesScreen}
        options={{ presentation: 'modal', animation: 'fade_from_bottom' }}
      />
      <Stack.Screen name="AddressMap" component={AddressMapScreen} />
      <Stack.Screen name="AccountSettings" component={AccountSettingsScreen} />
      <Stack.Screen name="Receipt" component={ReceiptScreen} />
    </Stack.Navigator>
  );
}

function RootNavigation() {
  const { authStatus, user } = useApp();

  if (authStatus === 'unknown') {
    return (
      <View style={styles.boot}>
        <Text style={styles.bootBrand}>Hera</Text>
        <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} />
      </View>
    );
  }

  const signedIn = authStatus === 'signedIn';

  return (
    <NavigationContainer ref={navigationRef} key={`${authStatus}-${user?.role ?? 'guest'}`}>
      {!signedIn ? <AuthNavigator /> : <MainNavigator />}
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <StatusBar barStyle="dark-content" />
          <RootNavigation />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  bootBrand: {
    ...typography.hero,
    fontSize: 40,
  },
});
