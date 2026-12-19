import { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatApiError, mobileApiFetch } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { type MobileCustomerUser, useMobileAuthStore } from '../stores/auth-store';
import { useMobileWishlistStore } from '../stores/wishlist-store';
import { COLORS } from '../theme/colors';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;

export function AuthScreen({ navigation, route }: Props) {
  const setSession = useMobileAuthStore((s) => s.setSession);
  const syncWishlist = useMobileWishlistStore((s) => s.syncFromServer);
  const currentApi = useMobileAuthStore((s) => s.apiBaseUrl);
  const setApiBaseUrl = useMobileAuthStore((s) => s.setApiBaseUrl);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [apiInput, setApiInput] = useState(currentApi);
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (apiInput.trim() && apiInput.trim() !== currentApi) {
      await setApiBaseUrl(apiInput);
    }

    if (mode === 'login') {
      if (identifier.trim().length < 3 || password.length < 8) {
        Alert.alert(
          'Missing Details',
          'Enter your email or 10-digit mobile number and password (at least 8 characters).',
        );
        return;
      }
    } else {
      const cleanPhone = phone.replace(/\D/g, '').slice(-10);
      const cleanEmail = email.trim().toLowerCase();
      if (fullName.trim().length < 2) {
        Alert.alert('Invalid Name', 'Please enter your full name.');
        return;
      }
      if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
        Alert.alert('Invalid Mobile', 'Enter a valid 10-digit Indian mobile number.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        Alert.alert('Email Required', 'Please enter a valid email address for order receipts.');
        return;
      }
      if (password.length < 8 || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
        Alert.alert(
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
          Alert.alert('Sign In Failed', formatApiError(res.error, 'Invalid credentials.'));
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
          }),
        });
        if (!res.success || !res.data) {
          Alert.alert(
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
      Alert.alert(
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
              onPress={() => setMode(m)}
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
          <TouchableOpacity
            onPress={() => void handleSubmit()}
            disabled={loading}
            style={[styles.submitBtn, loading && { opacity: 0.65 }]}
          >
            <Text style={styles.submitText}>
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In →' : 'Register & Continue →'}
            </Text>
          </TouchableOpacity>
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  scroll: { padding: 16, gap: 14 },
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
