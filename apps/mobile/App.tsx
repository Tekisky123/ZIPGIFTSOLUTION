import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { CustomerTabParamList, RootStackParamList } from './src/navigation/types';
import { AccountScreen } from './src/screens/AccountScreen';
import {
  EditProfileScreen,
  MyReviewsScreen,
  RemindersScreen,
  SavedAddressesScreen,
} from './src/screens/AccountSubScreens';
import { AuthScreen } from './src/screens/AuthScreen';
import { CartScreen } from './src/screens/CartScreen';
import { CheckoutScreen } from './src/screens/CheckoutScreen';
import { CustomScreen } from './src/screens/CustomScreen';
import { HelpCenterScreen } from './src/screens/HelpCenterScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { ProductDetailScreen } from './src/screens/ProductDetailScreen';
import { ShopScreen } from './src/screens/ShopScreen';
import { TrackOrderScreen } from './src/screens/TrackOrderScreen';
import { WishlistScreen } from './src/screens/WishlistScreen';
import { StaffQuickAddScreen } from './src/screens/StaffQuickAddScreen';
import { StaffBarcodeScanScreen } from './src/screens/StaffBarcodeScanScreen';
import { useMobileAuthStore } from './src/stores/auth-store';
import { useMobileCartStore } from './src/stores/cart-store';
import { useMobileWishlistStore } from './src/stores/wishlist-store';
import { COLORS } from './src/theme/colors';
import { BrandSplashScreen } from './src/components/BrandSplashScreen';
import { SpinOfferModal } from './src/components/SpinOfferModal';

const Tab = createBottomTabNavigator<CustomerTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

function CustomerTabs() {
  const cartCount = useMobileCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 10 : 6);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: COLORS.gold400,
        tabBarInactiveTintColor: COLORS.navy100,
        tabBarItemStyle: {
          paddingVertical: 2,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
        },
        tabBarStyle: {
          backgroundColor: COLORS.navy900,
          borderTopWidth: 1,
          borderTopColor: 'rgba(234, 179, 8, 0.38)',
          paddingTop: 4,
          paddingBottom: bottomInset,
          height: 58 + bottomInset,
        },
        tabBarIcon: ({ color, focused }) => {
          const icons: Record<
            keyof CustomerTabParamList,
            [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]
          > = {
            HomeTab: ['home', 'home-outline'],
            ShopTab: ['grid', 'grid-outline'],
            CustomTab: ['gift', 'gift-outline'],
            CartTab: ['bag-handle', 'bag-handle-outline'],
            AccountTab: ['person', 'person-outline'],
          };
          const [activeIcon, inactiveIcon] = icons[route.name];
          return <Ionicons name={focused ? activeIcon : inactiveIcon} size={22} color={color} />;
        },
      })}
    >
      <Tab.Screen name="HomeTab" component={HomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen name="ShopTab" component={ShopScreen} options={{ title: 'Shop' }} />
      <Tab.Screen name="CustomTab" component={CustomScreen} options={{ title: 'Studio' }} />
      <Tab.Screen
        name="CartTab"
        component={CartScreen}
        options={{
          title: 'Cart',
          tabBarBadge: cartCount > 0 ? cartCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: COLORS.gold500,
            color: COLORS.navy950,
            fontSize: 10,
            fontWeight: '900',
          },
        }}
      />
      <Tab.Screen name="AccountTab" component={AccountScreen} options={{ title: 'Account' }} />
    </Tab.Navigator>
  );
}

export default function App() {
  const hydrateAuth = useMobileAuthStore((s) => s.hydrate);
  const authHydrated = useMobileAuthStore((s) => s.hydrated);
  const syncWishlist = useMobileWishlistStore((s) => s.syncFromServer);
  const [currentRoute, setCurrentRoute] = useState<string>('HomeTab');
  const [minSplashElapsed, setMinSplashElapsed] = useState(false);
  const [splashDismissed, setSplashDismissed] = useState(false);

  useEffect(() => {
    void hydrateAuth().then(() => syncWishlist());
  }, [hydrateAuth, syncWishlist]);

  useEffect(() => {
    const minTimer = setTimeout(() => setMinSplashElapsed(true), 950);
    const safetyTimer = setTimeout(() => {
      setMinSplashElapsed(true);
    }, 2400);
    return () => {
      clearTimeout(minTimer);
      clearTimeout(safetyTimer);
    };
  }, []);

  const splashReady = authHydrated && minSplashElapsed;
  const handleSplashFinish = useCallback(() => {
    setSplashDismissed(true);
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <NavigationContainer
        ref={navigationRef}
        documentTitle={{
          formatter: (options) =>
            options?.title ? `GiftSolutionOnline · ${options.title}` : 'GiftSolutionOnline',
        }}
        onReady={() => {
          const name = navigationRef.getCurrentRoute()?.name;
          if (name) setCurrentRoute(name);
        }}
        onStateChange={() => {
          const name = navigationRef.getCurrentRoute()?.name;
          if (name) setCurrentRoute(name);
        }}
      >
        <Stack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.navy900 },
            headerTintColor: COLORS.gold400,
            headerTitleStyle: { color: COLORS.white, fontWeight: '700' },
          }}
        >
          <Stack.Screen name="MainTabs" component={CustomerTabs} options={{ headerShown: false }} />
          <Stack.Screen
            name="ProductDetail"
            component={ProductDetailScreen}
            options={{ title: 'Gift Details' }}
          />
          <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ title: 'Checkout' }} />
          <Stack.Screen name="Orders" component={OrdersScreen} options={{ title: 'My Orders' }} />
          <Stack.Screen
            name="TrackOrder"
            component={TrackOrderScreen}
            options={{ title: 'Track Order' }}
          />
          <Stack.Screen
            name="Auth"
            component={AuthScreen}
            options={{ title: 'Sign In / Register' }}
          />
          <Stack.Screen name="Wishlist" component={WishlistScreen} options={{ title: 'Wishlist' }} />
          <Stack.Screen
            name="EditProfile"
            component={EditProfileScreen}
            options={{ title: 'My Profile' }}
          />
          <Stack.Screen
            name="SavedAddresses"
            component={SavedAddressesScreen}
            options={{ title: 'Saved Addresses' }}
          />
          <Stack.Screen
            name="MyReviews"
            component={MyReviewsScreen}
            options={{ title: 'My Reviews' }}
          />
          <Stack.Screen
            name="Reminders"
            component={RemindersScreen}
            options={{ title: 'Occasion Reminders' }}
          />
          <Stack.Screen
            name="HelpCenter"
            component={HelpCenterScreen}
            options={{ title: 'Help, Legal & Licenses' }}
          />
          <Stack.Screen
            name="StaffQuickAdd"
            component={StaffQuickAddScreen}
            options={{ title: 'Quick Add & Barcodes' }}
          />
          <Stack.Screen
            name="StaffBarcodeScan"
            component={StaffBarcodeScanScreen}
            options={{ title: 'Scan / Search & Reprint' }}
          />
        </Stack.Navigator>
      </NavigationContainer>
      <SpinOfferModal currentRoute={splashDismissed ? currentRoute : undefined} />
      {!splashDismissed ? (
        <BrandSplashScreen ready={splashReady} onFinish={handleSplashFinish} />
      ) : null}
    </SafeAreaProvider>
  );
}
