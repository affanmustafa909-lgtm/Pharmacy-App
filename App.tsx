import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, StatusBar, StyleSheet, Text, View } from 'react-native';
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
import StoreDetailScreen from '@/app/store/[id]';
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

function CheckoutResume() {
  const { authStatus, pendingCheckout, clearPendingCheckout, selectStoreForCheckout } = useApp();
  const selectRef = useRef(selectStoreForCheckout);
  const clearRef = useRef(clearPendingCheckout);
  const inFlightRef = useRef(false);
  selectRef.current = selectStoreForCheckout;
  clearRef.current = clearPendingCheckout;

  useEffect(() => {
    if (authStatus !== 'signedIn') {
      inFlightRef.current = false;
      return;
    }
    if (pendingCheckout?.action !== 'checkout') return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const pending = pendingCheckout;

    const finish = (navigated: boolean) => {
      if (navigated) {
        clearRef.current();
        return;
      }
      // Allow a later retry if navigation was not ready yet.
      inFlightRef.current = false;
    };

    const run = async () => {
      try {
        if (pending.storeId) {
          await selectRef.current(pending.storeId).catch(() => undefined);
        }
        if (navigationRef.isReady()) {
          navigationRef.navigate('Checkout');
          finish(true);
          return;
        }
        setTimeout(() => {
          if (navigationRef.isReady()) {
            navigationRef.navigate('Checkout');
            finish(true);
          } else {
            finish(false);
          }
        }, 80);
      } catch {
        finish(false);
      }
    };
    void run();
  }, [authStatus, pendingCheckout]);

  return null;
}

function MainNavigator() {
  return (
    <>
      <CheckoutResume />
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
      <Stack.Screen
        name="StoreDetail"
        component={StoreDetailScreen}
        options={{ animation: 'slide_from_right', animationDuration: 340 }}
      />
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
    </>
  );
}


function GlobalMedicalBackground() {
  const floatOne = React.useRef(new Animated.Value(0)).current;
  const floatTwo = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const first = Animated.loop(
      Animated.sequence([
        Animated.timing(floatOne, {
          toValue: 1,
          duration: 4200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatOne, {
          toValue: 0,
          duration: 4200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const second = Animated.loop(
      Animated.sequence([
        Animated.timing(floatTwo, {
          toValue: 1,
          duration: 5200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatTwo, {
          toValue: 0,
          duration: 5200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    first.start();
    second.start();

    return () => {
      first.stop();
      second.stop();
    };
  }, [floatOne, floatTwo]);

  const moveOne = floatOne.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -18],
  });

  const moveTwo = floatTwo.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 20],
  });

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { zIndex: 999, elevation: 20 }]}
    >
      <Animated.View
        style={{
          position: 'absolute',
          top: '18%',
          right: '7%',
          width: 48,
          height: 21,
          borderRadius: 14,
          borderWidth: 2,
          borderColor: 'rgba(35,143,131,0.20)',
          backgroundColor: 'rgba(35,143,131,0.07)',
          transform: [{ translateY: moveOne }, { rotate: '-35deg' }],
        }}
      >
        <View
          style={{
            position: 'absolute',
            left: 22,
            top: 0,
            bottom: 0,
            width: 1,
            backgroundColor: 'rgba(35,143,131,0.20)',
          }}
        />
      </Animated.View>

      <Animated.Text
        style={{
          position: 'absolute',
          top: '43%',
          left: '5%',
          fontSize: 29,
          fontWeight: '300',
          color: 'rgba(35,143,131,0.16)',
          transform: [{ translateY: moveTwo }],
        }}
      >
        +
      </Animated.Text>

      <Animated.View
        style={{
          position: 'absolute',
          bottom: '23%',
          right: '9%',
          width: 43,
          height: 19,
          borderRadius: 14,
          borderWidth: 2,
          borderColor: 'rgba(35,143,131,0.18)',
          backgroundColor: 'rgba(35,143,131,0.06)',
          transform: [{ translateY: moveTwo }, { rotate: '35deg' }],
        }}
      >
        <View
          style={{
            position: 'absolute',
            left: 19,
            top: 0,
            bottom: 0,
            width: 1,
            backgroundColor: 'rgba(35,143,131,0.18)',
          }}
        />
      </Animated.View>

      <Animated.Text
        style={{
          position: 'absolute',
          bottom: '12%',
          left: '13%',
          fontSize: 25,
          fontWeight: '300',
          color: 'rgba(35,143,131,0.14)',
          transform: [{ translateY: moveOne }],
        }}
      >
        +
      </Animated.Text>
    </View>
  );
}
function RootNavigation() {
  const { authStatus, isAuthenticated, user } = useApp();

  if (authStatus === 'unknown') {
    return (
      <View style={styles.boot}>
        <Text style={styles.bootBrand}>Hera</Text>
        <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} />
      </View>
    );
  }

  // Gate on isAuthenticated (token + user), not authStatus alone, so soft/401 sessions reach Auth.
  const signedIn = isAuthenticated;

  return (
    <NavigationContainer ref={navigationRef} key={`${signedIn ? 'in' : 'out'}-${user?.role ?? 'guest'}`}>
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
          <View style={{ flex: 1 }}>
            <RootNavigation />
            <GlobalMedicalBackground />
          </View>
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
    backgroundColor: colors.accentSoft,
  },
  bootBrand: {
    ...typography.hero,
    fontSize: 42,
    color: colors.accentDark,
  },
});
