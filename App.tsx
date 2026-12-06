import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { Animated, Easing, StatusBar, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AiScreen from '@/app/(tabs)/ai';
import CartScreen from '@/app/(tabs)/cart';
import HomeScreen from '@/app/(tabs)/index';
import ProfileScreen from '@/app/(tabs)/profile';
import AccountSettingsScreen from '@/app/account-settings';
import AddressesScreen from '@/app/addresses';
import AuthScreen from '@/app/auth';
import CheckoutScreen from '@/app/checkout';
import NotificationsScreen from '@/app/notifications';
import OrderSuccessScreen from '@/app/order-success';
import OrdersScreen from '@/app/orders';
import PharmaciesScreen from '@/app/pharmacies';
import ReceiptScreen from '@/app/receipt';
import PrescriptionsScreen from '@/app/prescriptions';
import ProductScreen from '@/app/product/[id]';
import RemindersScreen from '@/app/reminders';
import ScanScreen from '@/app/scan';
import SearchScreen from '@/app/search';
import TrackOrderScreen from '@/app/track-order';
import { FloatingTabBar } from '@/components/FloatingTabBar';
import { AppProvider, useApp } from '@/context/AppContext';
import { navigationRef } from '@/navigation/router';
import type { RootStackParamList, TabParamList } from '@/navigation/types';
import { colors } from '@/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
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

function PremiumSplash() {
  const entrance = React.useRef(new Animated.Value(0)).current;
  const float = React.useRef(new Animated.Value(0)).current;
  const shimmer = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const entranceAnimation = Animated.spring(entrance, {
      toValue: 1,
      friction: 7,
      tension: 45,
      useNativeDriver: true,
    });

    const floatAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const shimmerAnimation = Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1250,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    entranceAnimation.start();
    floatAnimation.start();
    shimmerAnimation.start();

    return () => {
      entranceAnimation.stop();
      floatAnimation.stop();
      shimmerAnimation.stop();
    };
  }, [entrance, float, shimmer]);

  const floatingY = float.interpolate({
    inputRange: [0, 1],
    outputRange: [7, -9],
  });

  const shimmerX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-125, 190],
  });

  const logoScale = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [0.65, 1],
  });

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          position: 'absolute',
          width: 310,
          height: 310,
          borderRadius: 155,
          backgroundColor: 'rgba(45,184,168,0.055)',
          top: -125,
          right: -125,
        }}
      />

      <View
        style={{
          position: 'absolute',
          width: 270,
          height: 270,
          borderRadius: 135,
          backgroundColor: 'rgba(45,184,168,0.045)',
          bottom: -105,
          left: -115,
        }}
      />

      <Animated.Text
        style={{
          position: 'absolute',
          top: '24%',
          left: '17%',
          fontSize: 27,
          color: colors.accent,
          opacity: 0.55,
          transform: [{ translateY: floatingY }],
        }}
      >
        +
      </Animated.Text>

      <Animated.Text
        style={{
          position: 'absolute',
          top: '32%',
          right: '16%',
          fontSize: 23,
          color: colors.accent,
          opacity: 0.45,
          transform: [{ translateY: Animated.multiply(floatingY, -1) }],
        }}
      >
        ✦
      </Animated.Text>

      <Animated.Text
        style={{
          position: 'absolute',
          bottom: '29%',
          right: '20%',
          fontSize: 29,
          color: colors.accent,
          opacity: 0.4,
          transform: [{ translateY: floatingY }],
        }}
      >
        +
      </Animated.Text>

      <Animated.View
        style={{
          alignItems: 'center',
          opacity: entrance,
          transform: [{ scale: logoScale }, { translateY: floatingY }],
        }}
      >
        <View
          style={{
            width: 116,
            height: 116,
            borderRadius: 36,
            backgroundColor: colors.accent,
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: colors.accent,
            shadowOffset: { width: 0, height: 13 },
            shadowOpacity: 0.25,
            shadowRadius: 22,
            elevation: 12,
          }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                position: 'absolute',
                width: 15,
                height: 46,
                borderRadius: 5,
                backgroundColor: '#FFFFFF',
              }}
            />
            <View
              style={{
                position: 'absolute',
                width: 46,
                height: 15,
                borderRadius: 5,
                backgroundColor: '#FFFFFF',
              }}
            />
          </View>
        </View>

        <Text
          style={{
            marginTop: 28,
            fontSize: 35,
            fontWeight: '900',
            letterSpacing: 5,
            color: colors.text,
          }}
        >
          HERA
        </Text>

        <Text
          style={{
            marginTop: 9,
            fontSize: 13,
            fontWeight: '500',
            letterSpacing: 1.1,
            color: colors.textSecondary,
          }}
        >
          YOUR HEALTH, OUR PRIORITY
        </Text>
      </Animated.View>

      <View
        style={{
          position: 'absolute',
          bottom: '15%',
          width: 145,
          height: 4,
          borderRadius: 10,
          backgroundColor: 'rgba(45,184,168,0.13)',
          overflow: 'hidden',
        }}
      >
        <Animated.View
          style={{
            width: 65,
            height: 4,
            borderRadius: 10,
            backgroundColor: colors.accent,
            transform: [{ translateX: shimmerX }],
          }}
        />
      </View>

      <Text
        style={{
          position: 'absolute',
          bottom: '11%',
          fontSize: 11,
          letterSpacing: 1.5,
          color: colors.textSecondary,
        }}
      >
        PREPARING YOUR EXPERIENCE
      </Text>
    </View>
  );
}
function AppNavigation() {
  const { authReady, isAuthenticated } = useApp();

  if (!authReady) {
    return <PremiumSplash />;
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        initialRouteName={isAuthenticated ? 'Tabs' : 'Auth'}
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
        <Stack.Screen name="Scan" component={ScanScreen}
          options={{ animation: 'slide_from_bottom', animationDuration: 380 }} />
        <Stack.Screen name="Search" component={SearchScreen}
          options={{ presentation: 'modal', animation: 'fade_from_bottom' }} />
        <Stack.Screen name="Product" component={ProductScreen}
          options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="Auth" component={AuthScreen}
          initialParams={{ returnTo: 'Tabs', mode: 'signin' }}
          options={{ animation: 'slide_from_bottom', animationDuration: 360 }} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} />
        <Stack.Screen name="OrderSuccess" component={OrderSuccessScreen}
          options={{ animation: 'fade', animationDuration: 280, gestureEnabled: false }} />
        <Stack.Screen name="TrackOrder" component={TrackOrderScreen}
          options={{ animation: 'slide_from_right', animationDuration: 340 }} />
        <Stack.Screen name="Pharmacies" component={PharmaciesScreen} />
        <Stack.Screen name="Reminders" component={RemindersScreen} />
        <Stack.Screen name="Prescriptions" component={PrescriptionsScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="Orders" component={OrdersScreen} />
        <Stack.Screen name="Receipt" component={ReceiptScreen}
          options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="Addresses" component={AddressesScreen}
          options={{ presentation: 'modal', animation: 'fade_from_bottom' }} />
        <Stack.Screen name="AccountSettings" component={AccountSettingsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <AppNavigation />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}


