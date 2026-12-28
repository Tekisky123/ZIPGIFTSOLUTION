import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { CustomerTabParamList, RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';

type Props = CompositeScreenProps<
  BottomTabScreenProps<CustomerTabParamList, 'AccountTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

export function AccountScreen({ navigation }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const logout = useMobileAuthStore((s) => s.logout);

  const firstName = user?.fullName?.trim().split(' ')[0] ?? 'Guest';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Hello, {user ? firstName : 'Welcome'}</Text>
        <Text style={styles.headerSub}>GiftSolutionOnline Account</Text>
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
              <Text style={styles.userName}>Sign in for the best experience</Text>
              <Text style={styles.userSub}>
                Manage saved addresses, track orders, write reviews &amp; save occasion reminders.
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

        {/* Amazon-Style 2x2 Quick Action Pill Grid */}
        <View style={styles.quickPillGrid}>
          <TouchableOpacity
            onPress={() => navigation.navigate(user ? 'Orders' : 'TrackOrder')}
            style={styles.quickPill}
          >
            <Ionicons
              name={user ? 'receipt-outline' : 'location-outline'}
              size={18}
              color={COLORS.navy900}
            />
            <Text style={styles.quickPillText}>{user ? 'Your Orders' : 'Track Order'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('Wishlist')}
            style={styles.quickPill}
          >
            <Ionicons name="heart-outline" size={18} color={COLORS.navy900} />
            <Text style={styles.quickPillText}>Your Wishlist</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() =>
              user
                ? navigation.navigate('SavedAddresses')
                : navigation.navigate('MainTabs', { screen: 'CustomTab', params: { initialMode: 'hamper' } })
            }
            style={styles.quickPill}
          >
            <Ionicons
              name={user ? 'home-outline' : 'gift-outline'}
              size={18}
              color={COLORS.navy900}
            />
            <Text style={styles.quickPillText}>{user ? 'Addresses' : 'Custom Studio'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() =>
              user
                ? navigation.navigate('MyReviews')
                : navigation.navigate('HelpCenter', { initialTab: 'faqs' })
            }
            style={styles.quickPill}
          >
            <Ionicons
              name={user ? 'star-outline' : 'help-circle-outline'}
              size={18}
              color={COLORS.navy900}
            />
            <Text style={styles.quickPillText}>{user ? 'Your Reviews' : 'Help & FAQs'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.menuCard}>
          <Text style={styles.sectionHeading}>ORDERS &amp; ACCOUNT</Text>
          {user?.userType === 'STAFF' ? (
            <>
              <TouchableOpacity
                onPress={() => navigation.navigate('StaffQuickAdd')}
                style={[styles.menuRow, { backgroundColor: '#FFFBEB', borderRadius: 10, paddingHorizontal: 8, marginBottom: 4 }]}
              >
                <View style={[styles.menuIconCircle, { backgroundColor: COLORS.navy900 }]}>
                  <Ionicons name="add-circle-outline" size={18} color={COLORS.gold400} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuText}>Quick Add Product &amp; Print Barcodes</Text>
                  <Text style={styles.menuSub}>Camera snap, GS-SKU, Code 128 &amp; Epson M200 PDF</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.navy900} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('StaffBarcodeScan')}
                style={[styles.menuRow, { backgroundColor: '#F8FAFC', borderRadius: 10, paddingHorizontal: 8, marginBottom: 6 }]}
              >
                <View style={[styles.menuIconCircle, { backgroundColor: COLORS.navy900 }]}>
                  <Ionicons name="barcode-outline" size={18} color={COLORS.gold400} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuText}>Scan Barcode / SKU &amp; Reprint</Text>
                  <Text style={styles.menuSub}>Lookup stock, receive units &amp; reprint labels</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.navy900} />
              </TouchableOpacity>
            </>
          ) : null}
          {user ? (
            <>
              <TouchableOpacity
                onPress={() => navigation.navigate('Orders')}
                style={styles.menuRow}
              >
                <View style={styles.menuIconCircle}>
                  <Ionicons name="receipt-outline" size={18} color={COLORS.navy900} />
                </View>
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
                <View style={styles.menuIconCircle}>
                  <Ionicons name="home-outline" size={18} color={COLORS.navy900} />
                </View>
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
                <View style={styles.menuIconCircle}>
                  <Ionicons name="star-outline" size={18} color={COLORS.navy900} />
                </View>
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
                <View style={styles.menuIconCircle}>
                  <Ionicons name="calendar-outline" size={18} color={COLORS.navy900} />
                </View>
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
              <View style={styles.menuIconCircle}>
                <Ionicons name="location-outline" size={18} color={COLORS.navy900} />
              </View>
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
            <View style={styles.menuIconCircle}>
              <Ionicons name="heart-outline" size={18} color={COLORS.navy900} />
            </View>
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
            <View style={styles.menuIconCircle}>
              <Ionicons name="help-circle-outline" size={18} color={COLORS.navy900} />
            </View>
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
            <View style={styles.menuIconCircle}>
              <Ionicons name="document-text-outline" size={18} color={COLORS.navy900} />
            </View>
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
            <View style={styles.menuIconCircle}>
              <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.navy900} />
            </View>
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
            <View style={styles.menuIconCircle}>
              <Ionicons name="chatbubbles-outline" size={18} color={COLORS.navy900} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuText}>Support &amp; Grievance Redressal</Text>
              <Text style={styles.menuSub}>Raise a complaint ticket or contact Officer</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  header: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: { color: COLORS.white, fontSize: 19, fontWeight: '900' },
  headerSub: { color: COLORS.gold400, fontSize: 11, fontWeight: '700' },
  scroll: {
    padding: 14,
    paddingBottom: 32,
    gap: 12,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  profileCard: {
    backgroundColor: COLORS.navy900,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  userName: { color: COLORS.white, fontSize: 17, fontWeight: '800' },
  userSub: { color: COLORS.navy100, fontSize: 12, marginTop: 3 },
  signInBtn: {
    marginTop: 14,
    backgroundColor: COLORS.gold500,
    paddingVertical: 12,
    borderRadius: 11,
    alignItems: 'center',
  },
  signInText: { color: COLORS.navy950, fontWeight: '900', fontSize: 13 },
  logoutBtn: {
    borderWidth: 1,
    borderColor: COLORS.gold400,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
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
    borderRadius: 9,
    paddingVertical: 9,
    alignItems: 'center',
  },
  editProfileText: { color: COLORS.navy950, fontSize: 12, fontWeight: '900' },

  quickPillGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  quickPill: {
    width: '48.6%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  quickPillText: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },

  sectionHeading: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.gold700,
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  menuCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 6,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  menuIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuText: { flex: 1, fontSize: 14, fontWeight: '700', color: COLORS.navy900 },
  menuSub: { fontSize: 11, color: COLORS.slate500, marginTop: 1 },
});
