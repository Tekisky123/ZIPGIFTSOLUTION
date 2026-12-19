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
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { mobileApiFetch } from '../lib/api';
import type { CustomerTabParamList, RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';

type Props = CompositeScreenProps<
  BottomTabScreenProps<CustomerTabParamList, 'AccountTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

export function AccountScreen({ navigation }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const apiBaseUrl = useMobileAuthStore((s) => s.apiBaseUrl);
  const setApiBaseUrl = useMobileAuthStore((s) => s.setApiBaseUrl);
  const logout = useMobileAuthStore((s) => s.logout);

  const [serverUrl, setServerUrl] = useState(apiBaseUrl);
  const [testing, setTesting] = useState(false);

  async function handleSaveServer() {
    await setApiBaseUrl(serverUrl);
    Alert.alert('Saved', 'API endpoint updated cleanly.');
  }

  async function handleTestConnection() {
    setTesting(true);
    try {
      await setApiBaseUrl(serverUrl);
      const res = await mobileApiFetch<{ service: string; status: string }>('/healthz');
      if (res.success && res.data?.status === 'ok') {
        Alert.alert('Connected!', `Backend reachable (${res.data.service}).`);
      } else {
        Alert.alert(
          'Connection Failed',
          res.error?.message ?? 'Could not connect to backend API.',
        );
      }
    } finally {
      setTesting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Account</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.profileCard}>
          {user ? (
            <>
              <Text style={styles.userName}>{user.fullName}</Text>
              <Text style={styles.userSub}>
                {user.phone ?? user.email ?? 'Signed in Customer'}
              </Text>
              <TouchableOpacity
                onPress={() => void logout()}
                style={styles.logoutBtn}
              >
                <Text style={styles.logoutText}>Sign Out</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.userName}>Welcome to GiftSolutionOnline</Text>
              <Text style={styles.userSub}>Sign in to track orders &amp; save custom gift quotes.</Text>
              <TouchableOpacity
                onPress={() => navigation.navigate('Auth', undefined)}
                style={styles.signInBtn}
              >
                <Text style={styles.signInText}>Sign In / Create Account →</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <View style={styles.menuCard}>
          <TouchableOpacity
            onPress={() => navigation.navigate('Orders')}
            style={styles.menuRow}
          >
            <Ionicons name="receipt-outline" size={20} color={COLORS.navy900} />
            <Text style={styles.menuText}>My Orders</Text>
            <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('TrackOrder')}
            style={styles.menuRow}
          >
            <Ionicons name="location-outline" size={20} color={COLORS.navy900} />
            <Text style={styles.menuText}>Track an Order</Text>
            <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('Wishlist')}
            style={[styles.menuRow, { borderBottomWidth: 0 }]}
          >
            <Ionicons name="heart-outline" size={20} color={COLORS.navy900} />
            <Text style={styles.menuText}>Saved Wishlist</Text>
            <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
          </TouchableOpacity>
        </View>

        <View style={styles.menuCard}>
          <Text style={styles.apiLabel}>Backend API Endpoint</Text>
          <TextInput
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            style={styles.input}
          />
          <View style={styles.btnRow}>
            <TouchableOpacity onPress={() => void handleSaveServer()} style={[styles.saveBtn, { flex: 1 }]}>
              <Text style={styles.saveBtnText}>Update Server URL</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void handleTestConnection()}
              disabled={testing}
              style={[styles.testBtn, { flex: 1 }]}
            >
              <Text style={styles.testBtnText}>{testing ? 'Checking...' : 'Test Connection'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  header: { backgroundColor: COLORS.navy900, padding: 16 },
  headerTitle: { color: COLORS.white, fontSize: 18, fontWeight: '800' },
  scroll: { padding: 14, gap: 14 },
  profileCard: {
    backgroundColor: COLORS.navy900,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  userName: { color: COLORS.white, fontSize: 18, fontWeight: '800' },
  userSub: { color: COLORS.navy100, fontSize: 12, marginTop: 4 },
  signInBtn: {
    marginTop: 14,
    backgroundColor: COLORS.gold500,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  signInText: { color: COLORS.navy950, fontWeight: '900', fontSize: 13 },
  logoutBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: COLORS.gold400,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  logoutText: { color: COLORS.gold400, fontWeight: '700', fontSize: 12 },
  menuCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 8,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  menuText: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.navy900 },
  apiLabel: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    backgroundColor: COLORS.cream,
  },
  btnRow: { flexDirection: 'row', gap: 8 },
  saveBtn: {
    borderWidth: 1,
    borderColor: COLORS.navy900,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  testBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  testBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.gold400 },
});
