import { useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppTextInput as TextInput } from '../components/AppTextInput';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddressLocationPicker, AddressTypeChips } from '../components/AddressLocationPicker';
import { formatApiError, mobileApiFetch } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { type MobileCustomerUser, useMobileAuthStore } from '../stores/auth-store';
import { useMobileWishlistStore } from '../stores/wishlist-store';
import { COLORS } from '../theme/colors';
import { MOBILE_INDIAN_STATES } from '../types/catalog';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;

export function AuthScreen({ navigation, route }: Props) {
  const setSession = useMobileAuthStore((s) => s.setSession);
  const syncWishlist = useMobileWishlistStore((s) => s.syncFromServer);
  const currentApi = useMobileAuthStore((s) => s.apiBaseUrl);
  const setApiBaseUrl = useMobileAuthStore((s) => s.setApiBaseUrl);

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedState =
    MOBILE_INDIAN_STATES.find((s) => s.code === stateCode) ?? MOBILE_INDIAN_STATES[0]!;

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
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        showError('Email Required', 'Enter your registered email address.');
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
      if (identifier.trim().length < 3 || password.length < 8) {
        showError(
          'Missing Details',
          'Enter your email or 10-digit mobile number and password (at least 8 characters).',
        );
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
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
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
            portal: 'STOREFRONT',
          }),
        });
        if (!res.success || !res.data) {
          showError('Sign In Failed', formatApiError(res.error, 'Invalid credentials.'));
          return;
        }
        await setSession(res.data);
        await syncWishlist();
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
      } else {
        navigation.goBack();
      }
    } catch {
      showError(
        'Connection Error',
        'Could not reach API server. Verify API URL under Developer Server Connection below.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.tabs}>
          {(['login', 'register'] as const).map((m) => (
            <TouchableOpacity
              key={m}
              onPress={() => {
                setMode(m);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              style={[styles.tab, mode === m && styles.tabActive]}
            >
              <Text style={[styles.tabText, mode === m && styles.tabTextActive]}>
                {m === 'login' ? 'Sign In' : 'Create Account'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.card}>
          {mode === 'register' ? (
            <>
              <TextInput
                placeholder="Full Name *"
                value={fullName}
                onChangeText={setFullName}
                style={styles.input}
              />
              <TextInput
                placeholder="10-digit Mobile Number *"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                maxLength={10}
                style={styles.input}
              />
              <TextInput
                placeholder="Email Address *"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.input}
              />
              <Text style={styles.sectionMiniLabel}>Default Delivery Address (Saved for Checkout)</Text>
              <AddressTypeChips value={addressLabel} onChange={setAddressLabel} />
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
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>House / Flat / Shop / Building No. *</Text>
                <TextInput
                  placeholder="e.g. Flat 204, Sai Residency *"
                  value={addressLine1}
                  onChangeText={setAddressLine1}
                  style={styles.input}
                />
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Street, Colony &amp; Nearby Landmark (Optional)</Text>
                <TextInput
                  placeholder="e.g. Near Hanuman Mandir, Vazirabad"
                  value={addressLine2}
                  onChangeText={setAddressLine2}
                  style={styles.input}
                />
              </View>
              <View style={styles.row}>
                <View style={[styles.fieldGroup, { flex: 1, minWidth: 0 }]}>
                  <Text style={styles.fieldLabel}>City *</Text>
                  <TextInput
                    placeholder="City *"
                    value={city}
                    onChangeText={setCity}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.fieldGroup, { width: 120 }]}>
                  <Text style={styles.fieldLabel}>Pincode *</Text>
                  <TextInput
                    placeholder="Pincode *"
                    value={pincode}
                    onChangeText={setPincode}
                    keyboardType="number-pad"
                    maxLength={6}
                    style={styles.input}
                  />
                </View>
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>State *</Text>
                <TouchableOpacity
                  onPress={() => setShowStatePicker(true)}
                  style={styles.stateSelector}
                >
                  <Text style={styles.stateValue}>{selectedState.name}</Text>
                  <Text style={styles.stateLabel}>Change ▾</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : mode === 'forgot' ? (
            <>
              <Text style={styles.sectionMiniLabel}>Reset Forgotten Password</Text>
              <TextInput
                placeholder="Registered Email Address *"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.input}
              />
              {resetRequested ? (
                <>
                  <TextInput
                    placeholder="6-Digit Verification Code from Email *"
                    value={resetToken}
                    onChangeText={setResetToken}
                    keyboardType="number-pad"
                    maxLength={12}
                    autoCapitalize="none"
                    style={styles.input}
                  />
                  <TextInput
                    placeholder="New Password (min 8 chars, 1 Uppercase, 1 Number) *"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    style={styles.input}
                  />
                </>
              ) : null}
            </>
          ) : (
            <TextInput
              placeholder="Email or Mobile Number"
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              style={styles.input}
            />
          )}
          {mode !== 'forgot' ? (
            <TextInput
              placeholder={
                mode === 'register'
                  ? 'Password (min 8 chars, 1 Uppercase, 1 Number) *'
                  : 'Password *'
              }
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              style={styles.input}
            />
          ) : null}
          {successMsg ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{successMsg}</Text>
            </View>
          ) : null}
          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}
          <TouchableOpacity
            onPress={() => void handleSubmit()}
            disabled={loading}
            style={[styles.submitBtn, loading && { opacity: 0.65 }]}
          >
            <Text style={styles.submitText}>
              {loading
                ? 'Please wait...'
                : mode === 'forgot'
                  ? resetRequested
                    ? 'Verify Code & Reset Password →'
                    : 'Send Reset Code to Email →'
                  : mode === 'login'
                    ? 'Sign In →'
                    : 'Register & Continue →'}
            </Text>
          </TouchableOpacity>
          {mode === 'login' ? (
            <TouchableOpacity
              onPress={() => {
                setMode('forgot');
                setResetRequested(false);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              style={styles.forgotLinkBtn}
            >
              <Text style={styles.forgotLinkText}>Forgot Password? Reset here</Text>
            </TouchableOpacity>
          ) : mode === 'forgot' ? (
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
                  <Text style={styles.forgotLinkText}>Didn&apos;t receive email? Request new code</Text>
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
          ) : null}
        </View>

        <View style={styles.apiCard}>
          <Text style={styles.apiTitle}>API Server URL (LAN / Emulator)</Text>
          <TextInput
            value={apiInput}
            onChangeText={setApiInput}
            autoCapitalize="none"
            style={styles.input}
          />
          <Text style={styles.apiHint}>
            Android Emulator uses http://10.0.2.2:4000/api/v1 · Physical phone uses your PC IP (e.g.
            http://192.168.x.x:4000/api/v1) or live HTTPS API URL.
          </Text>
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
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  scroll: {
    padding: 16,
    gap: 14,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  sectionMiniLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.navy900,
    marginTop: 4,
  },
  fieldGroup: { gap: 4 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: COLORS.slate700 },
  stateSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 40,
    backgroundColor: COLORS.cream,
  },
  stateLabel: { fontSize: 12, color: COLORS.slate500, fontWeight: '600' },
  stateValue: { fontSize: 13, color: COLORS.navy900, fontWeight: '600' },
  errorBox: {
    backgroundColor: COLORS.rose50,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.rose700,
  },
  errorText: { fontSize: 12, fontWeight: '700', color: COLORS.rose700 },
  successBox: {
    backgroundColor: COLORS.emerald50,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.emerald700,
  },
  successText: { fontSize: 12, fontWeight: '700', color: COLORS.emerald700 },
  forgotLinkBtn: { paddingVertical: 6, alignItems: 'center' },
  forgotLinkText: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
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
  tabs: { flexDirection: 'row', gap: 8 },
  tab: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  tabText: { fontSize: 13, fontWeight: '700', color: COLORS.navy900 },
  tabTextActive: { color: COLORS.gold400 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.navy900,
    backgroundColor: COLORS.cream,
  },
  submitBtn: {
    backgroundColor: COLORS.gold500,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  submitText: { color: COLORS.navy950, fontSize: 14, fontWeight: '900' },
  apiCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    gap: 6,
  },
  apiTitle: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  apiHint: { fontSize: 11, color: COLORS.slate500 },
});
