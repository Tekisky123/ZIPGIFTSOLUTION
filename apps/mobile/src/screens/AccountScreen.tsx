import { useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppTextInput as TextInput } from '../components/AppTextInput';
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
  const [showDevBox, setShowDevBox] = useState(false);
  const [connMsg, setConnMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function handleSaveServer() {
    await setApiBaseUrl(serverUrl);
    const msg = 'API endpoint updated cleanly.';
    setConnMsg({ type: 'ok', text: msg });
    if (Platform.OS !== 'web') Alert.alert('Saved', msg);
  }

  async function handleTestConnection() {
    setTesting(true);
    setConnMsg(null);
    try {
      await setApiBaseUrl(serverUrl);
      const res = await mobileApiFetch<{ service: string; status: string }>('/healthz');
      if (res.success && res.data?.status === 'ok') {
        const msg = `Connected (${res.data.service}).`;
        setConnMsg({ type: 'ok', text: msg });
        if (Platform.OS !== 'web') Alert.alert('Connected!', msg);
      } else {
        const msg = res.error?.message ?? 'Could not connect to backend API.';
        setConnMsg({ type: 'err', text: msg });
        if (Platform.OS !== 'web') Alert.alert('Connection Failed', msg);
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
              <View style={styles.profileTop}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText}>
                    {user.fullName.trim().slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>{user.fullName}</Text>
                  {user.email ? <Text style={styles.userSub}>{user.email}</Text> : null}
                  {user.phone ? <Text style={styles.userSub}>{user.phone}</Text> : null}
                </View>
              </View>
              <View style={styles.profileActions}>
                <TouchableOpacity
                  onPress={() => navigation.navigate('EditProfile')}
                  style={styles.editProfileBtn}
                >
                  <Text style={styles.editProfileText}>Edit Profile &amp; Stats</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => void logout()} style={styles.logoutBtn}>
                  <Text style={styles.logoutText}>Sign Out</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.userName}>Welcome to GiftSolutionOnline</Text>
              <Text style={styles.userSub}>
                Sign in to manage addresses, track orders, write reviews &amp; save gift reminders.
              </Text>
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
          <Text style={styles.sectionHeading}>ORDERS &amp; ACCOUNT</Text>
          {user ? (
            <>
              <TouchableOpacity
                onPress={() => navigation.navigate('Orders')}
                style={styles.menuRow}
              >
                <Ionicons name="receipt-outline" size={20} color={COLORS.navy900} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuText}>My Orders &amp; Tracking</Text>
                  <Text style={styles.menuSub}>Track live status, offers &amp; GST bills</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('SavedAddresses')}
                style={styles.menuRow}
              >
                <Ionicons name="home-outline" size={20} color={COLORS.navy900} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuText}>Saved Addresses</Text>
                  <Text style={styles.menuSub}>Manage default &amp; gift delivery addresses</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('MyReviews')}
                style={styles.menuRow}
              >
                <Ionicons name="star-outline" size={20} color={COLORS.navy900} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuText}>Product Reviews &amp; Ratings</Text>
                  <Text style={styles.menuSub}>Rate purchased gifts &amp; edit your reviews</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('Reminders')}
                style={styles.menuRow}
              >
                <Ionicons name="calendar-outline" size={20} color={COLORS.navy900} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuText}>Occasion Reminders</Text>
                  <Text style={styles.menuSub}>Birthdays &amp; anniversaries alerts</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              onPress={() => navigation.navigate('TrackOrder')}
              style={styles.menuRow}
            >
              <Ionicons name="location-outline" size={20} color={COLORS.navy900} />
              <View style={{ flex: 1 }}>
                <Text style={styles.menuText}>Track an Order</Text>
                <Text style={styles.menuSub}>Check status with Order ID &amp; mobile number</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
            </TouchableOpacity>
          )}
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
          <Text style={styles.sectionHeading}>HELP, POLICIES &amp; LICENSES</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('HelpCenter', { initialTab: 'faqs' })}
            style={styles.menuRow}
          >
            <Ionicons name="help-circle-outline" size={20} color={COLORS.navy900} />
            <View style={{ flex: 1 }}>
              <Text style={styles.menuText}>FAQs &amp; Help Center</Text>
              <Text style={styles.menuSub}>Delivery, custom gifts, returns &amp; refunds</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('HelpCenter', { initialTab: 'policies' })}
            style={styles.menuRow}
          >
            <Ionicons name="document-text-outline" size={20} color={COLORS.navy900} />
            <View style={{ flex: 1 }}>
              <Text style={styles.menuText}>Terms, Privacy &amp; Policies</Text>
              <Text style={styles.menuSub}>Terms, privacy, shipping, cancellation &amp; returns</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('HelpCenter', { initialTab: 'business' })}
            style={styles.menuRow}
          >
            <Ionicons name="shield-checkmark-outline" size={20} color={COLORS.navy900} />
            <View style={{ flex: 1 }}>
              <Text style={styles.menuText}>Business Info, GSTIN &amp; Licenses</Text>
              <Text style={styles.menuSub}>Partnership entity, FSSAI, GST &amp; store desk</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('HelpCenter', { initialTab: 'grievance' })}
            style={[styles.menuRow, { borderBottomWidth: 0 }]}
          >
            <Ionicons name="chatbubbles-outline" size={20} color={COLORS.navy900} />
            <View style={{ flex: 1 }}>
              <Text style={styles.menuText}>Support &amp; Grievance Redressal</Text>
              <Text style={styles.menuSub}>Raise a complaint ticket or contact Officer</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
          </TouchableOpacity>
        </View>

        <View style={styles.menuCard}>
          <TouchableOpacity
            onPress={() => setShowDevBox((v) => !v)}
            style={styles.devToggleRow}
          >
            <Text style={styles.apiLabel}>Developer Server Connection</Text>
            <Text style={styles.devToggleText}>{showDevBox ? 'Hide ▴' : 'Configure ▾'}</Text>
          </TouchableOpacity>
          {showDevBox ? (
            <>
              <TextInput
                value={serverUrl}
                onChangeText={setServerUrl}
                autoCapitalize="none"
                style={styles.input}
              />
              <View style={styles.btnRow}>
                <TouchableOpacity
                  onPress={() => void handleSaveServer()}
                  style={[styles.saveBtn, { flex: 1 }]}
                >
                  <Text style={styles.saveBtnText}>Update Server URL</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void handleTestConnection()}
                  disabled={testing}
                  style={[styles.testBtn, { flex: 1 }]}
                >
                  <Text style={styles.testBtnText}>
                    {testing ? 'Checking...' : 'Test Connection'}
                  </Text>
                </TouchableOpacity>
              </View>
              {connMsg ? (
                <View
                  style={[
                    styles.connBox,
                    connMsg.type === 'ok' ? styles.connOk : styles.connErr,
                  ]}
                >
                  <Text
                    style={[
                      styles.connText,
                      { color: connMsg.type === 'ok' ? COLORS.emerald700 : COLORS.rose700 },
                    ]}
                  >
                    {connMsg.text}
                  </Text>
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  header: { backgroundColor: COLORS.navy900, padding: 16 },
  headerTitle: { color: COLORS.white, fontSize: 18, fontWeight: '800' },
  scroll: {
    padding: 14,
    gap: 14,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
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
    borderWidth: 1,
    borderColor: COLORS.gold400,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  logoutText: { color: COLORS.gold400, fontWeight: '700', fontSize: 12 },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: COLORS.navy950, fontSize: 20, fontWeight: '900' },
  profileActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  editProfileBtn: {
    flex: 1,
    backgroundColor: COLORS.gold500,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  editProfileText: { color: COLORS.navy950, fontSize: 12, fontWeight: '900' },
  sectionHeading: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.gold600,
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  devToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  devToggleText: { fontSize: 12, fontWeight: '700', color: COLORS.gold600 },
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
  menuSub: { fontSize: 11, color: COLORS.slate500, marginTop: 1 },
  connBox: { borderRadius: 8, padding: 9, borderWidth: 1 },
  connOk: { backgroundColor: COLORS.emerald50, borderColor: COLORS.emerald700 },
  connErr: { backgroundColor: COLORS.rose50, borderColor: COLORS.rose700 },
  connText: { fontSize: 12, fontWeight: '700' },
  apiLabel: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: COLORS.navy900,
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
