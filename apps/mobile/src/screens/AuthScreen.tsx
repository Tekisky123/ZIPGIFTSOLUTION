import { useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppTextInput as TextInput } from '../components/AppTextInput';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddressLocationPicker, AddressTypeChips } from '../components/AddressLocationPicker';
import { WelcomeVideoExperience } from '../components/WelcomeVideoExperience';
import { formatApiError, mobileApiFetch } from '../lib/api';
import { GS_BRAND_LOGO, HERO_BANNER_IMAGES } from '../lib/banners';
import type { RootStackParamList } from '../navigation/types';
import { type MobileCustomerUser, useMobileAuthStore } from '../stores/auth-store';
import { useMobileWishlistStore } from '../stores/wishlist-store';
import { COLORS } from '../theme/colors';
import { MOBILE_INDIAN_STATES } from '../types/catalog';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TRUST_HIGHLIGHTS = [
  {
    icon: 'shield-checkmark-outline' as const,
    title: 'Easy & Secure Shopping',
    sub: 'Encrypted sign in & safe checkout',
  },
  {
    icon: 'flash-outline' as const,
    title: 'Fastest Delivery',
    sub: 'Quick dispatch with live tracking',
  },
  {
    icon: 'gift-outline' as const,
    title: 'Gifts for Every Occasion',
    sub: 'Custom hampers & venue decor',
  },
  {
    icon: 'star-outline' as const,
    title: 'Trusted Shopping Experience',
    sub: 'Verified quality & GST invoices',
  },
] as const;

export function AuthScreen({ navigation, route }: Props) {
  const { width } = useWindowDimensions();
  const isWide = width >= 860;
  const setSession = useMobileAuthStore((s) => s.setSession);
  const syncWishlist = useMobileWishlistStore((s) => s.syncFromServer);
  const currentApi = useMobileAuthStore((s) => s.apiBaseUrl);
  const setApiBaseUrl = useMobileAuthStore((s) => s.setApiBaseUrl);

  const [showWelcome, setShowWelcome] = useState(() => !route.params?.returnToCheckout);
  const authFade = useRef(
    new Animated.Value(route.params?.returnToCheckout ? 1 : 0),
  ).current;

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [staffLoginMode, setStaffLoginMode] = useState(false);
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [addressLabel, setAddressLabel] = useState('Home');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('Nanded');
  const [stateCode, setStateCode] = useState('27');
  const [showStatePicker, setShowStatePicker] = useState(false);
  const [pincode, setPincode] = useState('431601');
  const [apiInput, setApiInput] = useState(currentApi);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedState =
    MOBILE_INDIAN_STATES.find((s) => s.code === stateCode) ?? MOBILE_INDIAN_STATES[0]!;

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: !showWelcome });
  }, [navigation, showWelcome]);

  function handleStartFromWelcome(initialMode: 'login' | 'register' = 'login') {
    setMode(initialMode);
    setResetRequested(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowWelcome(false);
    authFade.setValue(0);
    Animated.timing(authFade, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }

  function handleSkipWelcome() {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'HomeTab' } }],
      });
    }
  }

  function showError(title: string, message: string) {
    setErrorMsg(message);
    if (Platform.OS !== 'web') {
      Alert.alert(title, message);
    }
  }

  async function handleSubmit() {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (apiInput.trim() && apiInput.trim() !== currentApi) {
      await setApiBaseUrl(apiInput);
    }

    if (mode === 'forgot') {
      const cleanEmail = email.trim().toLowerCase();
      if (!EMAIL_REGEX.test(cleanEmail)) {
        showError('Invalid Email', 'Enter a valid registered email address (e.g. name@example.com).');
        return;
      }
      setLoading(true);
      try {
        if (!resetRequested) {
          const res = await mobileApiFetch<{ sent: boolean }>(
            '/auth/forgot-password',
            {
              method: 'POST',
              body: JSON.stringify({ email: cleanEmail }),
            },
          );
          if (!res.success) {
            showError('Reset Failed', formatApiError(res.error, 'Could not send reset email.'));
            return;
          }
          setResetToken('');
          setResetRequested(true);
          setSuccessMsg(
            `If an account exists for ${cleanEmail}, a 6-digit reset code was sent to your email. Check Inbox or Spam.`,
          );
        } else {
          if (resetToken.trim().length < 6) {
            showError('Code Required', 'Enter the 6-digit verification code sent to your email.');
            return;
          }
          if (password.length < 8 || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
            showError(
              'Weak Password',
              'Password must be at least 8 characters and include at least 1 uppercase letter and 1 number.',
            );
            return;
          }
          const res = await mobileApiFetch('/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({
              email: cleanEmail,
              token: resetToken.trim(),
              newPassword: password,
            }),
          });
          if (!res.success) {
            showError('Reset Failed', formatApiError(res.error, 'Invalid or expired reset code.'));
            return;
          }
          setPassword('');
          setResetToken('');
          setResetRequested(false);
          setMode('login');
          setSuccessMsg('Password reset successfully. Sign in with your new password.');
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'login') {
      const cleanId = identifier.trim();
      if (cleanId.length < 3) {
        showError('Missing Details', 'Enter your registered email address or 10-digit mobile number.');
        return;
      }
      if (cleanId.includes('@') && !EMAIL_REGEX.test(cleanId)) {
        showError('Invalid Email', 'Enter a valid email address (e.g. name@example.com).');
        return;
      }
      if (/^\d+$/.test(cleanId) && cleanId.length < 10) {
        showError('Invalid Mobile', 'Enter a valid 10-digit mobile number or your email address.');
        return;
      }
      if (password.length < 8) {
        showError('Invalid Password', 'Password must be at least 8 characters.');
        return;
      }
    } else {
      const cleanPhone = phone.replace(/\D/g, '').slice(-10);
      const cleanEmail = email.trim().toLowerCase();
      if (fullName.trim().length < 2) {
        showError('Invalid Name', 'Please enter your full name.');
        return;
      }
      if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
        showError('Invalid Mobile', 'Enter a valid 10-digit Indian mobile number.');
        return;
      }
      if (!EMAIL_REGEX.test(cleanEmail)) {
        showError('Email Required', 'Please enter a valid email address for order receipts.');
        return;
      }
      if (
        addressLine1.trim().length < 3 ||
        city.trim().length < 2 ||
        !/^[1-9]\d{5}$/.test(pincode.trim())
      ) {
        showError(
          'Address Required',
          'Enter your house address, city, and a valid 6-digit pincode so checkout auto-fills next time.',
        );
        return;
      }
      if (password.length < 8 || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
        showError(
          'Weak Password',
          'Password must be at least 8 characters and include at least 1 uppercase letter and 1 number.',
        );
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await mobileApiFetch<{
          accessToken: string;
          refreshToken?: string;
          user: MobileCustomerUser;
        }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            identifier: identifier.trim(),
            password,
            portal: staffLoginMode ? 'ADMIN' : 'STOREFRONT',
          }),
        });
        if (!res.success || !res.data) {
          showError('Sign In Failed', formatApiError(res.error, 'Invalid credentials.'));
          return;
        }
        await setSession(res.data);
        if (res.data.user.userType === 'CUSTOMER') {
          await syncWishlist();
        }
      } else {
        const cleanPhone = phone.replace(/\D/g, '').slice(-10);
        const res = await mobileApiFetch<{
          accessToken: string;
          refreshToken?: string;
          user: MobileCustomerUser;
        }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            phone: cleanPhone,
            email: email.trim().toLowerCase(),
            password,
            address: {
              label: addressLabel || 'Home',
              line1: addressLine1.trim(),
              line2: addressLine2.trim() || undefined,
              city: city.trim(),
              state: selectedState.name,
              stateCode: selectedState.code,
              pincode: pincode.trim(),
            },
          }),
        });
        if (!res.success || !res.data) {
          showError(
            'Registration Failed',
            formatApiError(res.error, 'Check all fields and retry.'),
          );
          return;
        }
        await setSession(res.data);
        await syncWishlist();
      }

      if (route.params?.returnToCheckout) {
        navigation.replace('Checkout');
      } else if (staffLoginMode) {
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs', params: { screen: 'AccountTab' } }],
        });
      } else {
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs', params: { screen: 'HomeTab' } }],
        });
      }
    } catch {
      setShowServerConfig(true);
      showError(
        'Connection Error',
        'Could not reach API server. Verify API URL under Developer Server Settings below.',
      );
    } finally {
      setLoading(false);
    }
  }

  const trustCard = (
    <View style={styles.trustCard}>
      <Text style={styles.trustHeading}>WHY SHOP WITH GIFT SOLUTION</Text>
      <View style={styles.trustGrid}>
        {TRUST_HIGHLIGHTS.map((item) => (
          <View key={item.title} style={styles.trustTile}>
            <View style={styles.trustIconCircle}>
              <Ionicons name={item.icon} size={17} color={COLORS.navy900} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.trustTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.trustSub} numberOfLines={2}>
                {item.sub}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );

  const heroBanner = (
    <View style={styles.heroBanner}>
      <Image
        source={HERO_BANNER_IMAGES.surpriseGifts}
        style={styles.heroBg}
        resizeMode="cover"
      />
      <View style={styles.heroOverlay}>
        <View style={styles.heroTopRow}>
          <View style={styles.brandChip}>
            <View style={styles.gsBadge}>
              <Image
                source={GS_BRAND_LOGO}
                style={styles.gsBadgeImage}
                resizeMode="contain"
                accessibilityLabel="Gift Solution Logo"
              />
            </View>
            <Text style={styles.brandChipText}>Gift Solution Online</Text>
          </View>
          {!route.params?.returnToCheckout ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                authFade.setValue(0);
                setShowWelcome(true);
              }}
              style={styles.occasionPill}
            >
              <Ionicons name="videocam-outline" size={11} color={COLORS.navy950} />
              <Text style={styles.occasionPillText}>Welcome</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.occasionPill}>
              <Ionicons name="sparkles" size={11} color={COLORS.navy950} />
              <Text style={styles.occasionPillText}>Curated Gifting</Text>
            </View>
          )}
        </View>

        <View style={styles.heroCopy}>
          <Text style={styles.heroTitle}>Welcome to Gift Solution</Text>
          <Text style={styles.heroSubtitle}>Gift for every occasion.</Text>
          {route.params?.returnToCheckout ? (
            <View style={styles.checkoutNoticePill}>
              <Ionicons name="bag-check-outline" size={13} color={COLORS.gold400} />
              <Text style={styles.checkoutNoticeText}>
                Sign in or create an account to complete your checkout
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );

  if (showWelcome) {
    return (
      <WelcomeVideoExperience
        onStart={handleStartFromWelcome}
        onSkip={handleSkipWelcome}
      />
    );
  }

  return (
    <Animated.View style={{ flex: 1, opacity: authFade }}>
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={[styles.scroll, isWide && styles.scrollWide]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={isWide ? styles.wideLayout : styles.stackLayout}>
          <View style={isWide ? styles.wideLeftCol : undefined}>
            {heroBanner}
            {isWide ? trustCard : null}
          </View>

          <View style={isWide ? styles.wideRightCol : undefined}>
            {/* Clean Segmented Tabs */}
            <View style={styles.tabsShell}>
              {(['login', 'register'] as const).map((m) => {
                const active = mode === m || (mode === 'forgot' && m === 'login');
                return (
                  <TouchableOpacity
                    key={m}
                    activeOpacity={0.9}
                    onPress={() => {
                      setMode(m);
                      setResetRequested(false);
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    style={[styles.tab, active && styles.tabActive]}
                  >
                    <Ionicons
                      name={m === 'login' ? 'log-in-outline' : 'person-add-outline'}
                      size={16}
                      color={active ? COLORS.gold400 : COLORS.navy900}
                    />
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {m === 'login' ? 'Sign In' : 'Create Account'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.card}>
              {mode === 'login' ? (
                <View style={styles.formHeader}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.formTitle}>
                      {staffLoginMode ? 'Staff & Inventory Sign In' : 'Sign in to your account'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => setStaffLoginMode((v) => !v)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor: staffLoginMode ? COLORS.navy900 : COLORS.navy50,
                        borderWidth: 1,
                        borderColor: staffLoginMode ? COLORS.gold400 : COLORS.navy100,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '800',
                          color: staffLoginMode ? COLORS.gold400 : COLORS.navy900,
                        }}
                      >
                        {staffLoginMode ? 'Staff Mode ✓' : 'Staff Login'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.formSub}>
                    {staffLoginMode
                      ? 'Quick Add products, print Code 128 barcodes & manage inventory'
                      : 'Track orders, manage saved addresses & unlock member offers'}
                  </Text>
                </View>
              ) : mode === 'register' ? (
                <View style={styles.formHeader}>
                  <Text style={styles.formTitle}>Create your Gift Solution account</Text>
                  <Text style={styles.formSub}>
                    Quick 1-minute setup with saved doorstep delivery details
                  </Text>
                </View>
              ) : (
                <View style={styles.formHeader}>
                  <Text style={styles.formTitle}>Reset your password</Text>
                  <Text style={styles.formSub}>
                    We&apos;ll send a 6-digit verification code to your registered email
                  </Text>
                </View>
              )}

              {mode === 'register' ? (
                <>
                  {/* Section 1: Personal Details */}
                  <View style={styles.stepSectionHeader}>
                    <View style={styles.stepBadge}>
                      <Text style={styles.stepBadgeText}>1</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.sectionMiniLabel}>Personal Details</Text>
                      <Text style={styles.sectionMiniSub}>
                        For order receipts &amp; live WhatsApp/SMS tracking
                      </Text>
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Full Name *</Text>
                    <View style={styles.inputBox}>
                      <Ionicons name="person-outline" size={17} color={COLORS.slate500} />
                      <TextInput
                        placeholder="Enter your full name *"
                        value={fullName}
                        onChangeText={setFullName}
                        style={styles.inputInner}
                      />
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <View style={styles.labelRow}>
                      <Text style={styles.fieldLabel}>10-digit Mobile Number *</Text>
                      {/^[6-9]\d{9}$/.test(phone.replace(/\D/g, '').slice(-10)) ? (
                        <Text style={styles.validHint}>✓ Valid mobile</Text>
                      ) : null}
                    </View>
                    <View style={styles.inputBox}>
                      <Ionicons name="call-outline" size={17} color={COLORS.slate500} />
                      <View style={styles.phonePrefixBadge}>
                        <Text style={styles.phonePrefixText}>+91</Text>
                      </View>
                      <TextInput
                        placeholder="10-digit mobile number *"
                        value={phone}
                        onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 10))}
                        keyboardType="phone-pad"
                        maxLength={10}
                        style={styles.inputInner}
                      />
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <View style={styles.labelRow}>
                      <Text style={styles.fieldLabel}>Email Address *</Text>
                      {EMAIL_REGEX.test(email.trim().toLowerCase()) ? (
                        <Text style={styles.validHint}>✓ Valid email</Text>
                      ) : null}
                    </View>
                    <View style={styles.inputBox}>
                      <Ionicons name="mail-outline" size={17} color={COLORS.slate500} />
                      <TextInput
                        placeholder="you@example.com *"
                        value={email}
                        onChangeText={setEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        style={styles.inputInner}
                      />
                    </View>
                  </View>

                  {/* Section 2: Default Delivery Address */}
                  <View style={styles.addressSectionCard}>
                    <View style={styles.stepSectionHeader}>
                      <View style={styles.stepBadge}>
                        <Text style={styles.stepBadgeText}>2</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.sectionMiniLabel}>Default Delivery Address</Text>
                        <Text style={styles.sectionMiniSub}>
                          Auto-fills at checkout (editable anytime)
                        </Text>
                      </View>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Save Address As</Text>
                      <AddressTypeChips value={addressLabel} onChange={setAddressLabel} />
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>Quick Locate &amp; Pincode Check</Text>
                      <AddressLocationPicker
                        currentLine1={addressLine1}
                        currentLine2={addressLine2}
                        currentCity={city}
                        currentPincode={pincode}
                        onApplyAddress={(resolved) => {
                          if (resolved.line1) setAddressLine1(resolved.line1);
                          if (resolved.line2) setAddressLine2(resolved.line2);
                          if (resolved.city) setCity(resolved.city);
                          if (resolved.pincode) setPincode(resolved.pincode);
                          if (resolved.stateCode) setStateCode(resolved.stateCode);
                        }}
                      />
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>House / Flat / Shop / Building No. *</Text>
                      <View style={[styles.inputBox, styles.inputBoxWhite]}>
                        <Ionicons name="home-outline" size={17} color={COLORS.slate500} />
                        <TextInput
                          placeholder="e.g. Flat 204, Sai Residency *"
                          value={addressLine1}
                          onChangeText={setAddressLine1}
                          style={styles.inputInner}
                        />
                      </View>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>
                        Street, Colony &amp; Nearby Landmark (Optional)
                      </Text>
                      <View style={[styles.inputBox, styles.inputBoxWhite]}>
                        <Ionicons name="navigate-outline" size={17} color={COLORS.slate500} />
                        <TextInput
                          placeholder="e.g. Near Hanuman Mandir, Vazirabad"
                          value={addressLine2}
                          onChangeText={setAddressLine2}
                          style={styles.inputInner}
                        />
                      </View>
                    </View>

                    <View style={styles.row}>
                      <View style={[styles.fieldGroup, { flex: 1, minWidth: 0 }]}>
                        <Text style={styles.fieldLabel}>City *</Text>
                        <View style={[styles.inputBox, styles.inputBoxWhite]}>
                          <Ionicons name="business-outline" size={16} color={COLORS.slate500} />
                          <TextInput
                            placeholder="City *"
                            value={city}
                            onChangeText={setCity}
                            style={styles.inputInner}
                          />
                        </View>
                      </View>
                      <View style={[styles.fieldGroup, { width: 132 }]}>
                        <Text style={styles.fieldLabel}>Pincode *</Text>
                        <View style={[styles.inputBox, styles.inputBoxWhite]}>
                          <Ionicons name="pin-outline" size={16} color={COLORS.slate500} />
                          <TextInput
                            placeholder="6 digits *"
                            value={pincode}
                            onChangeText={(t) => setPincode(t.replace(/\D/g, '').slice(0, 6))}
                            keyboardType="number-pad"
                            maxLength={6}
                            style={styles.inputInner}
                          />
                        </View>
                      </View>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>State *</Text>
                      <TouchableOpacity
                        onPress={() => setShowStatePicker(true)}
                        style={[styles.stateSelector, styles.inputBoxWhite]}
                      >
                        <View style={styles.stateLeft}>
                          <Ionicons name="map-outline" size={16} color={COLORS.slate500} />
                          <Text style={styles.stateValue}>{selectedState.name}</Text>
                        </View>
                        <Text style={styles.stateLabel}>Change ▾</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Section 3: Security */}
                  <View style={styles.stepSectionHeader}>
                    <View style={styles.stepBadge}>
                      <Text style={styles.stepBadgeText}>3</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.sectionMiniLabel}>Account Security</Text>
                      <Text style={styles.sectionMiniSub}>Create a strong password</Text>
                    </View>
                  </View>
                </>
              ) : mode === 'forgot' ? (
                <>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Registered Email Address</Text>
                    <View style={styles.inputBox}>
                      <Ionicons name="mail-outline" size={17} color={COLORS.slate500} />
                      <TextInput
                        placeholder="Registered Email Address *"
                        value={email}
                        onChangeText={setEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        style={styles.inputInner}
                      />
                    </View>
                  </View>
                  {resetRequested ? (
                    <>
                      <View style={styles.fieldGroup}>
                        <Text style={styles.fieldLabel}>Verification Code</Text>
                        <View style={styles.inputBox}>
                          <Ionicons name="key-outline" size={17} color={COLORS.slate500} />
                          <TextInput
                            placeholder="6-Digit Verification Code from Email *"
                            value={resetToken}
                            onChangeText={setResetToken}
                            keyboardType="number-pad"
                            maxLength={12}
                            autoCapitalize="none"
                            style={styles.inputInner}
                          />
                        </View>
                      </View>
                      <View style={styles.fieldGroup}>
                        <Text style={styles.fieldLabel}>New Password</Text>
                        <View style={styles.inputBox}>
                          <Ionicons name="lock-closed-outline" size={17} color={COLORS.slate500} />
                          <TextInput
                            placeholder="New Password (min 8 chars, 1 Uppercase, 1 Number) *"
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry={!showPassword}
                            style={styles.inputInner}
                          />
                          <TouchableOpacity
                            onPress={() => setShowPassword((prev) => !prev)}
                            style={styles.eyeBtn}
                            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                          >
                            <Ionicons
                              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                              size={19}
                              color={COLORS.slate500}
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </>
                  ) : null}
                </>
              ) : (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Email or Mobile Number</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="mail-outline" size={17} color={COLORS.slate500} />
                    <TextInput
                      placeholder="Enter your email or 10-digit mobile"
                      value={identifier}
                      onChangeText={setIdentifier}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      style={styles.inputInner}
                    />
                  </View>
                </View>
              )}

              {mode !== 'forgot' ? (
                <View style={styles.fieldGroup}>
                  <View style={styles.labelRow}>
                    <Text style={styles.fieldLabel}>Password</Text>
                    {mode === 'login' ? (
                      <TouchableOpacity
                        onPress={() => {
                          setMode('forgot');
                          setResetRequested(false);
                          setErrorMsg(null);
                          setSuccessMsg(null);
                        }}
                      >
                        <Text style={styles.forgotInlineText}>Forgot Password?</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <View style={styles.inputBox}>
                    <Ionicons name="lock-closed-outline" size={17} color={COLORS.slate500} />
                    <TextInput
                      placeholder={
                        mode === 'register'
                          ? 'Min 8 chars, 1 Uppercase, 1 Number *'
                          : 'Enter your password *'
                      }
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      style={styles.inputInner}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword((prev) => !prev)}
                      style={styles.eyeBtn}
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={19}
                        color={COLORS.slate500}
                      />
                    </TouchableOpacity>
                  </View>
                  {mode === 'register' ? (
                    <View style={styles.pwRulesRow}>
                      {[
                        { label: '8+ characters', met: password.length >= 8 },
                        { label: '1 uppercase', met: /[A-Z]/.test(password) },
                        { label: '1 number', met: /[0-9]/.test(password) },
                      ].map((rule) => (
                        <View
                          key={rule.label}
                          style={[styles.pwRulePill, rule.met && styles.pwRulePillMet]}
                        >
                          <Ionicons
                            name={rule.met ? 'checkmark-circle' : 'ellipse-outline'}
                            size={11}
                            color={rule.met ? COLORS.emerald700 : COLORS.slate400}
                          />
                          <Text style={[styles.pwRuleText, rule.met && styles.pwRuleTextMet]}>
                            {rule.label}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}

              {successMsg ? (
                <View style={styles.successBox}>
                  <Ionicons name="checkmark-circle" size={16} color={COLORS.emerald700} />
                  <Text style={styles.successText}>{successMsg}</Text>
                </View>
              ) : null}
              {errorMsg ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={16} color={COLORS.rose700} />
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => void handleSubmit()}
                disabled={loading}
                style={[styles.submitBtn, loading && { opacity: 0.72 }]}
              >
                {loading ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={COLORS.navy950} />
                    <Text style={styles.submitText}>
                      {mode === 'login'
                        ? 'Signing In...'
                        : mode === 'register'
                          ? 'Creating Account...'
                          : 'Please wait...'}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.submitText}>
                    {mode === 'forgot'
                      ? resetRequested
                        ? 'Verify Code & Reset Password →'
                        : 'Send Reset Code to Email →'
                      : mode === 'login'
                        ? 'Sign In →'
                        : 'Create Account & Continue →'}
                  </Text>
                )}
              </TouchableOpacity>

              {mode === 'login' ? (
                <View style={styles.switchPromptRow}>
                  <Text style={styles.switchPromptLabel}>New to Gift Solution?</Text>
                  <TouchableOpacity
                    onPress={() => {
                      setMode('register');
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                  >
                    <Text style={styles.switchPromptLink}>Create your account →</Text>
                  </TouchableOpacity>
                </View>
              ) : mode === 'register' ? (
                <View style={styles.switchPromptRow}>
                  <Text style={styles.switchPromptLabel}>Already have an account?</Text>
                  <TouchableOpacity
                    onPress={() => {
                      setMode('login');
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                  >
                    <Text style={styles.switchPromptLink}>Sign In →</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={{ gap: 2 }}>
                  {resetRequested ? (
                    <TouchableOpacity
                      onPress={() => {
                        setResetRequested(false);
                        setResetToken('');
                        setErrorMsg(null);
                        setSuccessMsg(null);
                      }}
                      style={styles.forgotLinkBtn}
                    >
                      <Text style={styles.forgotLinkText}>
                        Didn&apos;t receive email? Request new code
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    onPress={() => {
                      setMode('login');
                      setResetRequested(false);
                      setErrorMsg(null);
                    }}
                    style={styles.forgotLinkBtn}
                  >
                    <Text style={styles.forgotLinkText}>← Back to Sign In</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {!isWide ? trustCard : null}

            {/* Clean Collapsible Developer Server Connection */}
            <View style={styles.apiCard}>
              <TouchableOpacity
                onPress={() => setShowServerConfig((v) => !v)}
                style={styles.apiToggleRow}
              >
                <View style={styles.apiToggleLeft}>
                  <Ionicons name="server-outline" size={14} color={COLORS.slate500} />
                  <Text style={styles.apiTitle}>Developer Server Settings</Text>
                </View>
                <Text style={styles.apiToggleCta}>
                  {showServerConfig ? 'Hide ▴' : 'Configure ▾'}
                </Text>
              </TouchableOpacity>
              {showServerConfig ? (
                <View style={{ gap: 6, marginTop: 6 }}>
                  <TextInput
                    value={apiInput}
                    onChangeText={setApiInput}
                    autoCapitalize="none"
                    style={styles.input}
                  />
                  <Text style={styles.apiHint}>
                    Android Emulator uses http://10.0.2.2:4000/api/v1 · Physical phone uses your PC
                    IP (e.g. http://192.168.x.x:4000/api/v1) or live HTTPS API URL.
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={showStatePicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowStatePicker(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Select State</Text>
            <ScrollView style={{ maxHeight: 340 }}>
              {MOBILE_INDIAN_STATES.map((st) => (
                <TouchableOpacity
                  key={st.code}
                  onPress={() => {
                    setStateCode(st.code);
                    setShowStatePicker(false);
                  }}
                  style={[styles.stateOption, st.code === stateCode && styles.stateOptionActive]}
                >
                  <Text style={styles.stateOptionText}>{st.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              onPress={() => setShowStatePicker(false)}
              style={styles.modalCloseBtn}
            >
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  scroll: {
    padding: 14,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  scrollWide: {
    maxWidth: 1020,
    paddingVertical: 22,
  },
  stackLayout: {
    gap: 14,
  },
  wideLayout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 20,
  },
  wideLeftCol: {
    flex: 4,
    minWidth: 0,
    gap: 14,
  },
  wideRightCol: {
    flex: 5,
    minWidth: 0,
    gap: 12,
  },

  heroBanner: {
    height: 158,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#10213D',
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.48)',
  },
  heroBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  heroOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 15,
    backgroundColor: 'rgba(16, 33, 61, 0.78)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brandChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  gsBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gsBadgeImage: {
    width: '100%',
    height: '100%',
  },
  brandChipText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '800',
  },
  occasionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold400,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  occasionPillText: {
    color: COLORS.navy950,
    fontSize: 10,
    fontWeight: '900',
  },
  heroCopy: {
    gap: 3,
  },
  heroTitle: {
    color: COLORS.white,
    fontSize: 21,
    fontWeight: '900',
  },
  heroSubtitle: {
    color: COLORS.gold400,
    fontSize: 13,
    fontWeight: '700',
  },
  checkoutNoticePill: {
    marginTop: 4,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(7, 19, 39, 0.72)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.4)',
  },
  checkoutNoticeText: {
    color: COLORS.gold100,
    fontSize: 10,
    fontWeight: '700',
  },

  tabsShell: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 4,
    shadowColor: '#10213D',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: '#10213D',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.navy900,
  },
  tabTextActive: {
    color: COLORS.gold400,
  },

  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 12,
    shadowColor: '#10213D',
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 2,
  },
  formHeader: {
    gap: 2,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  formTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#10213D',
  },
  formSub: {
    fontSize: 12,
    color: COLORS.slate500,
    lineHeight: 16,
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  stepSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 2,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#10213D',
    borderWidth: 1,
    borderColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    color: COLORS.gold400,
    fontSize: 11,
    fontWeight: '900',
  },
  sectionMiniLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#10213D',
  },
  sectionMiniSub: {
    fontSize: 11,
    color: COLORS.slate500,
  },
  addressSectionCard: {
    backgroundColor: COLORS.cream,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
    marginTop: 2,
  },
  fieldGroup: { gap: 5 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: COLORS.slate700 },
  validHint: { fontSize: 10, fontWeight: '800', color: COLORS.emerald700 },
  phonePrefixBadge: {
    backgroundColor: COLORS.navy50,
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  phonePrefixText: { fontSize: 11, fontWeight: '800', color: '#10213D' },
  forgotInlineText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#10213D',
    textDecorationLine: 'underline',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 12,
    paddingLeft: 12,
    paddingRight: 8,
    minHeight: 46,
    backgroundColor: COLORS.cream,
  },
  inputBoxWhite: {
    backgroundColor: COLORS.white,
  },
  inputInner: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.navy900,
    ...(Platform.OS === 'web' ? ({ outlineWidth: 0, outlineStyle: 'none' } as never) : {}),
  },
  eyeBtn: {
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pwRulesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  pwRulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.slate100,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pwRulePillMet: {
    backgroundColor: COLORS.emerald50,
  },
  pwRuleText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.slate500,
  },
  pwRuleTextMet: {
    color: COLORS.emerald700,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.navy900,
    backgroundColor: COLORS.cream,
  },
  stateSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 46,
    backgroundColor: COLORS.cream,
  },
  stateLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stateLabel: { fontSize: 12, color: COLORS.slate500, fontWeight: '700' },
  stateValue: { fontSize: 13, color: COLORS.navy900, fontWeight: '700' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: COLORS.rose50,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.rose700,
  },
  errorText: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.rose700 },
  successBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: COLORS.emerald50,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.emerald700,
  },
  successText: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.emerald700 },
  submitBtn: {
    backgroundColor: COLORS.gold500,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    borderWidth: 1,
    borderColor: COLORS.gold600,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitText: { color: COLORS.navy950, fontSize: 14, fontWeight: '900' },
  switchPromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 4,
  },
  switchPromptLabel: { fontSize: 12, color: COLORS.slate500 },
  switchPromptLink: { fontSize: 12, fontWeight: '800', color: '#10213D' },
  forgotLinkBtn: { paddingVertical: 6, alignItems: 'center' },
  forgotLinkText: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },

  trustCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  trustHeading: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.gold700,
    letterSpacing: 0.7,
  },
  trustGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  trustTile: {
    width: '48.6%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 9,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  trustIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: COLORS.gold50,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustTitle: { fontSize: 11, fontWeight: '800', color: COLORS.navy900, lineHeight: 14 },
  trustSub: { fontSize: 10, color: COLORS.slate500, lineHeight: 13, marginTop: 1 },

  apiCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  apiToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  apiToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  apiTitle: { fontSize: 11, fontWeight: '700', color: COLORS.slate700 },
  apiToggleCta: { fontSize: 11, fontWeight: '800', color: '#10213D' },
  apiHint: { fontSize: 11, color: COLORS.slate500 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7,19,39,0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    gap: 10,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy900 },
  stateOption: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  stateOptionActive: { backgroundColor: COLORS.gold50 },
  stateOptionText: { fontSize: 13, fontWeight: '600', color: COLORS.navy900 },
  modalCloseBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 4,
  },
  modalCloseText: { color: COLORS.gold400, fontWeight: '800' },
});
