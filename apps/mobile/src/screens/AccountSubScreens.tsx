import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AddressLocationPicker, AddressTypeChips } from '../components/AddressLocationPicker';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';
import { MOBILE_INDIAN_STATES } from '../types/catalog';

// ============================================================================
// 1. EDIT PROFILE SCREEN
// ============================================================================

export function EditProfileScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'EditProfile'>) {
  const user = useMobileAuthStore((s) => s.user);
  const updateUserProfile = useMobileAuthStore((s) => s.updateUserProfile);

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [memberSince, setMemberSince] = useState<string | null>(null);
  const [counts, setCounts] = useState<{
    orders: number;
    addresses: number;
    reviews: number;
    reminders: number;
    wishlistItems: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Password management state
  const [pwMode, setPwMode] = useState<'change' | 'forgot'>('change');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadProfile = useCallback(async () => {
    if (!user) return;
    setLoadError(null);
    const res = await mobileApiFetch<{
      fullName: string;
      email: string | null;
      phone: string;
      loyaltyPoints: number;
      memberSince: string;
      counts: {
        orders: number;
        addresses: number;
        reviews: number;
        reminders: number;
        wishlistItems: number;
      };
    }>('/storefront/profile');
    if (res.success && res.data) {
      setFullName(res.data.fullName);
      setEmail(res.data.email ?? '');
      setPhone(res.data.phone.replace(/^\+91/, ''));
      setLoyaltyPoints(res.data.loyaltyPoints);
      setMemberSince(res.data.memberSince);
      setCounts(res.data.counts);
    } else {
      setLoadError(formatApiError(res.error, 'Could not load profile stats.'));
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
    }, [loadProfile]),
  );

  async function handleSave() {
    setFeedback(null);
    if (fullName.trim().length < 2) {
      setFeedback({ type: 'err', text: 'Full name must be at least 2 characters.' });
      return;
    }

    setSaving(true);
    try {
      const res = await mobileApiFetch<{
        fullName: string;
        email: string | null;
        phone: string | null;
      }>('/storefront/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
        }),
      });
      if (!res.success || !res.data) {
        setFeedback({
          type: 'err',
          text: formatApiError(res.error, 'Could not update profile.'),
        });
        return;
      }
      await updateUserProfile({
        fullName: res.data.fullName,
      });
      setFeedback({ type: 'ok', text: 'Name updated successfully.' });
      if (Platform.OS !== 'web') Alert.alert('Saved', 'Name updated successfully.');
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword() {
    setPwFeedback(null);
    if (currentPassword.length < 8) {
      setPwFeedback({ type: 'err', text: 'Enter your current password.' });
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPwFeedback({
        type: 'err',
        text: 'New password must be 8+ chars with at least 1 uppercase letter and 1 number.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwFeedback({ type: 'err', text: 'New password and confirmation do not match.' });
      return;
    }
    setPwSaving(true);
    try {
      const res = await mobileApiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!res.success) {
        setPwFeedback({ type: 'err', text: formatApiError(res.error, 'Could not change password.') });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwFeedback({ type: 'ok', text: 'Password changed successfully.' });
    } finally {
      setPwSaving(false);
    }
  }

  async function handleRequestReset() {
    setPwFeedback(null);
    if (!email.trim()) {
      setPwFeedback({ type: 'err', text: 'No registered email found for this account.' });
      return;
    }
    setPwSaving(true);
    try {
      const res = await mobileApiFetch<{ sent: boolean; previewToken?: string }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim().toLowerCase() }),
        },
      );
      if (!res.success) {
        setPwFeedback({ type: 'err', text: formatApiError(res.error, 'Could not request reset.') });
        return;
      }
      setResetRequested(true);
      if (res.data?.previewToken) {
        setResetToken(res.data.previewToken);
        setPwFeedback({
          type: 'ok',
          text: 'Reset token generated for your account. Enter your new password below.',
        });
      } else {
        setPwFeedback({
          type: 'ok',
          text: `Reset instructions sent to ${email}. Paste your reset token and new password below.`,
        });
      }
    } finally {
      setPwSaving(false);
    }
  }

  async function handleCompleteReset() {
    setPwFeedback(null);
    if (resetToken.trim().length < 32) {
      setPwFeedback({ type: 'err', text: 'Enter a valid reset token.' });
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPwFeedback({
        type: 'err',
        text: 'New password must be 8+ chars with at least 1 uppercase letter and 1 number.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwFeedback({ type: 'err', text: 'New password and confirmation do not match.' });
      return;
    }
    setPwSaving(true);
    try {
      const res = await mobileApiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken.trim(), newPassword }),
      });
      if (!res.success) {
        setPwFeedback({ type: 'err', text: formatApiError(res.error, 'Could not reset password.') });
        return;
      }
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setResetRequested(false);
      setPwMode('change');
      setPwFeedback({
        type: 'ok',
        text: 'Password reset successfully. Use your new password on your next sign-in.',
      });
    } finally {
      setPwSaving(false);
    }
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.emptySub}>Please sign in to edit your profile.</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('Auth', undefined)}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>Sign In →</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {loadError ? (
          <View style={[styles.msgBox, styles.msgErr]}>
            <Text style={[styles.msgText, { color: COLORS.rose700 }]}>{loadError}</Text>
          </View>
        ) : null}

        <View style={styles.summaryStrip}>
          <TouchableOpacity
            onPress={() => navigation.navigate('Orders')}
            style={styles.statBox}
          >
            <Text style={styles.statVal}>{counts?.orders ?? 0}</Text>
            <Text style={styles.statLabel}>Orders</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('SavedAddresses')}
            style={styles.statBox}
          >
            <Text style={styles.statVal}>{counts?.addresses ?? 0}</Text>
            <Text style={styles.statLabel}>Addresses</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('MyReviews')}
            style={styles.statBox}
          >
            <Text style={styles.statVal}>{counts?.reviews ?? 0}</Text>
            <Text style={styles.statLabel}>Reviews</Text>
          </TouchableOpacity>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{loyaltyPoints}</Text>
            <Text style={styles.statLabel}>Points</Text>
          </View>
        </View>
        <Text style={styles.pointsHint}>
          Earn 1 Loyalty Point for every ₹100 on confirmed orders.
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account Details</Text>
          {memberSince ? (
            <Text style={styles.subText}>
              Member since {new Date(memberSince).toLocaleDateString()}
            </Text>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Full Name *</Text>
            <TextInput value={fullName} onChangeText={setFullName} style={styles.input} />
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.rowBetween}>
              <Text style={styles.fieldLabel}>Registered Email Address</Text>
              <Text style={styles.lockedTag}>Locked</Text>
            </View>
            <TextInput
              value={email}
              editable={false}
              style={[styles.input, styles.inputLocked]}
            />
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.rowBetween}>
              <Text style={styles.fieldLabel}>Registered Mobile Number</Text>
              <Text style={styles.lockedTag}>Locked</Text>
            </View>
            <TextInput
              value={phone}
              editable={false}
              style={[styles.input, styles.inputLocked]}
            />
            <Text style={styles.lockExplain}>
              Email and mobile number cannot be changed after registration for order &amp; bill
              security.
            </Text>
          </View>

          {feedback ? (
            <View style={[styles.msgBox, feedback.type === 'ok' ? styles.msgOk : styles.msgErr]}>
              <Text
                style={[
                  styles.msgText,
                  { color: feedback.type === 'ok' ? COLORS.emerald700 : COLORS.rose700 },
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          ) : null}

          <TouchableOpacity
            onPress={() => void handleSave()}
            disabled={saving}
            style={[styles.primaryBtn, saving && { opacity: 0.65 }]}
          >
            <Text style={styles.primaryBtnText}>
              {saving ? 'Saving...' : 'Save Name Change'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Password &amp; Security</Text>
            <TouchableOpacity
              onPress={() => {
                setPwFeedback(null);
                setPwMode((m) => (m === 'change' ? 'forgot' : 'change'));
              }}
            >
              <Text style={styles.pwToggleLink}>
                {pwMode === 'change' ? 'Forgot Password?' : 'Use Current Password'}
              </Text>
            </TouchableOpacity>
          </View>

          {pwMode === 'change' ? (
            <>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Current Password *</Text>
                <TextInput
                  placeholder="Enter current password"
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  secureTextEntry
                  style={styles.input}
                />
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>New Password *</Text>
                <TextInput
                  placeholder="Min 8 chars, 1 Uppercase, 1 Number"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  style={styles.input}
                />
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Confirm New Password *</Text>
                <TextInput
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  style={styles.input}
                />
              </View>
              {pwFeedback ? (
                <View
                  style={[styles.msgBox, pwFeedback.type === 'ok' ? styles.msgOk : styles.msgErr]}
                >
                  <Text
                    style={[
                      styles.msgText,
                      { color: pwFeedback.type === 'ok' ? COLORS.emerald700 : COLORS.rose700 },
                    ]}
                  >
                    {pwFeedback.text}
                  </Text>
                </View>
              ) : null}
              <TouchableOpacity
                onPress={() => void handleChangePassword()}
                disabled={pwSaving}
                style={[styles.primaryBtn, pwSaving && { opacity: 0.65 }]}
              >
                <Text style={styles.primaryBtnText}>
                  {pwSaving ? 'Updating...' : 'Change Password'}
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.subText}>
                Reset password for your registered email ({email || 'not set'}).
              </Text>
              {!resetRequested ? (
                <>
                  {pwFeedback ? (
                    <View
                      style={[
                        styles.msgBox,
                        pwFeedback.type === 'ok' ? styles.msgOk : styles.msgErr,
                      ]}
                    >
                      <Text
                        style={[
                          styles.msgText,
                          { color: pwFeedback.type === 'ok' ? COLORS.emerald700 : COLORS.rose700 },
                        ]}
                      >
                        {pwFeedback.text}
                      </Text>
                    </View>
                  ) : null}
                  <TouchableOpacity
                    onPress={() => void handleRequestReset()}
                    disabled={pwSaving}
                    style={[styles.goldBtn, pwSaving && { opacity: 0.65 }]}
                  >
                    <Text style={styles.goldBtnText}>
                      {pwSaving ? 'Requesting...' : 'Send Password Reset Code →'}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Reset Token *</Text>
                    <TextInput
                      placeholder="Paste reset token"
                      value={resetToken}
                      onChangeText={setResetToken}
                      autoCapitalize="none"
                      style={styles.input}
                    />
                  </View>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>New Password *</Text>
                    <TextInput
                      placeholder="Min 8 chars, 1 Uppercase, 1 Number"
                      value={newPassword}
                      onChangeText={setNewPassword}
                      secureTextEntry
                      style={styles.input}
                    />
                  </View>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Confirm New Password *</Text>
                    <TextInput
                      placeholder="Re-enter new password"
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry
                      style={styles.input}
                    />
                  </View>
                  {pwFeedback ? (
                    <View
                      style={[
                        styles.msgBox,
                        pwFeedback.type === 'ok' ? styles.msgOk : styles.msgErr,
                      ]}
                    >
                      <Text
                        style={[
                          styles.msgText,
                          { color: pwFeedback.type === 'ok' ? COLORS.emerald700 : COLORS.rose700 },
                        ]}
                      >
                        {pwFeedback.text}
                      </Text>
                    </View>
                  ) : null}
                  <TouchableOpacity
                    onPress={() => void handleCompleteReset()}
                    disabled={pwSaving}
                    style={[styles.primaryBtn, pwSaving && { opacity: 0.65 }]}
                  >
                    <Text style={styles.primaryBtnText}>
                      {pwSaving ? 'Resetting...' : 'Reset Password →'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ============================================================================
// 2. SAVED ADDRESSES SCREEN
// ============================================================================

interface AddressRow {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  isDefault: boolean;
}

export function SavedAddressesScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'SavedAddresses'>) {
  const user = useMobileAuthStore((s) => s.user);
  const [addresses, setAddresses] = useState<AddressRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [label, setLabel] = useState('Home');
  const [recipientName, setRecipientName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('Nanded');
  const [stateCode, setStateCode] = useState('27');
  const [pincode, setPincode] = useState('431601');
  const [showStatePicker, setShowStatePicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedState =
    MOBILE_INDIAN_STATES.find((s) => s.code === stateCode) ?? MOBILE_INDIAN_STATES[0]!;

  const loadAddresses = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    const res = await mobileApiFetch<AddressRow[]>('/storefront/addresses');
    if (res.success && Array.isArray(res.data)) {
      setAddresses(res.data);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  async function handleAddAddress() {
    setFeedback(null);
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (recipientName.trim().length < 2 || line1.trim().length < 3 || city.trim().length < 2) {
      setFeedback('Enter recipient name, house address, and city.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone) || !/^[1-9]\d{5}$/.test(pincode.trim())) {
      setFeedback('Enter a valid 10-digit mobile number and 6-digit pincode.');
      return;
    }

    setSaving(true);
    try {
      const res = await mobileApiFetch('/storefront/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: label.trim() || 'Home',
          recipientName: recipientName.trim(),
          phone: cleanPhone,
          line1: line1.trim(),
          line2: line2.trim() || undefined,
          city: city.trim(),
          state: selectedState.name,
          stateCode: selectedState.code,
          pincode: pincode.trim(),
          isDefault: addresses.length === 0,
        }),
      });
      if (!res.success) {
        setFeedback(formatApiError(res.error, 'Could not save address.'));
        return;
      }
      setLine1('');
      setLine2('');
      setShowAdd(false);
      await loadAddresses();
    } finally {
      setSaving(false);
    }
  }

  async function handleSetDefault(id: string) {
    await mobileApiFetch(`/storefront/addresses/${id}/default`, { method: 'PATCH' });
    await loadAddresses();
  }

  async function handleDelete(id: string) {
    await mobileApiFetch(`/storefront/addresses/${id}`, { method: 'DELETE' });
    await loadAddresses();
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.emptySub}>Sign in to manage your saved delivery addresses.</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('Auth', undefined)}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>Sign In →</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => setShowAdd((v) => !v)} style={styles.goldBtn}>
          <Text style={styles.goldBtnText}>
            {showAdd ? 'Cancel' : '+ Add New Delivery Address'}
          </Text>
        </TouchableOpacity>

        {showAdd ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>New Delivery Address</Text>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Address Type</Text>
              <AddressTypeChips value={label} onChange={setLabel} />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Recipient Name *</Text>
              <TextInput value={recipientName} onChangeText={setRecipientName} style={styles.input} />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>10-digit Mobile *</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                maxLength={10}
                style={styles.input}
              />
            </View>
            <AddressLocationPicker
              currentLine1={line1}
              currentLine2={line2}
              currentCity={city}
              currentPincode={pincode}
              onApplyAddress={(resolved) => {
                if (resolved.line1) setLine1(resolved.line1);
                if (resolved.line2) setLine2(resolved.line2);
                if (resolved.city) setCity(resolved.city);
                if (resolved.pincode) setPincode(resolved.pincode);
                if (resolved.stateCode) setStateCode(resolved.stateCode);
              }}
            />
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>House / Flat / Shop / Building No. *</Text>
              <TextInput
                placeholder="e.g. Flat 204, Sai Residency *"
                value={line1}
                onChangeText={setLine1}
                style={styles.input}
              />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Street, Colony &amp; Nearby Landmark (Optional)</Text>
              <TextInput
                placeholder="e.g. Near Hanuman Mandir, Vazirabad"
                value={line2}
                onChangeText={setLine2}
                style={styles.input}
              />
            </View>
            <View style={styles.row}>
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={styles.fieldLabel}>City *</Text>
                <TextInput value={city} onChangeText={setCity} style={styles.input} />
              </View>
              <View style={[styles.fieldGroup, { width: 130 }]}>
                <Text style={styles.fieldLabel}>Pincode *</Text>
                <TextInput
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
                <Text style={styles.subText}>Change ▾</Text>
              </TouchableOpacity>
            </View>
            {feedback ? (
              <View style={[styles.msgBox, styles.msgErr]}>
                <Text style={[styles.msgText, { color: COLORS.rose700 }]}>{feedback}</Text>
              </View>
            ) : null}
            <TouchableOpacity
              onPress={() => void handleAddAddress()}
              disabled={saving}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : 'Save Address'}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator color={COLORS.navy900} style={{ marginTop: 20 }} />
        ) : addresses.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.emptySub}>
              No saved addresses yet. Add one above or place an order to save automatically.
            </Text>
          </View>
        ) : (
          addresses.map((addr) => (
            <View key={addr.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>
                  {addr.label} · {addr.recipientName}
                </Text>
                {addr.isDefault ? (
                  <View style={styles.defaultPill}>
                    <Text style={styles.defaultPillText}>Default</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.subText}>
                {addr.line1}
                {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} - {addr.pincode}
              </Text>
              <Text style={styles.subText}>Phone: {addr.phone}</Text>
              <View style={styles.row}>
                {!addr.isDefault ? (
                  <TouchableOpacity
                    onPress={() => void handleSetDefault(addr.id)}
                    style={styles.outlineBtn}
                  >
                    <Text style={styles.outlineBtnText}>Set Default</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => void handleDelete(addr.id)}
                  style={styles.deleteBtn}
                >
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <Modal
        visible={showStatePicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowStatePicker(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Select State</Text>
            <ScrollView style={{ maxHeight: 320 }}>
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
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ============================================================================
// 3. MY PRODUCT REVIEWS SCREEN
// ============================================================================

interface ReviewRow {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  productImage: string | null;
  rating: number;
  title?: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  updatedAt: string;
}

interface PendingReviewProduct {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
}

export function MyReviewsScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'MyReviews'>) {
  const user = useMobileAuthStore((s) => s.user);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [pending, setPending] = useState<PendingReviewProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [draftProduct, setDraftProduct] = useState<PendingReviewProduct | null>(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    const res = await mobileApiFetch<{
      reviews: ReviewRow[];
      pendingProducts: PendingReviewProduct[];
    }>('/storefront/reviews');
    if (res.success && res.data) {
      setReviews(res.data.reviews);
      setPending(res.data.pendingProducts);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  async function handleSubmitReview() {
    if (!draftProduct) return;
    setFeedback(null);
    if (comment.trim().length < 3) {
      setFeedback('Please write at least a short review comment.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await mobileApiFetch('/storefront/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: draftProduct.id,
          rating,
          title: title.trim() || undefined,
          comment: comment.trim(),
        }),
      });
      if (!res.success) {
        setFeedback(formatApiError(res.error, 'Could not submit review.'));
        return;
      }
      setDraftProduct(null);
      setTitle('');
      setComment('');
      setRating(5);
      await loadReviews();
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.emptySub}>Sign in to view and write product reviews.</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('Auth', undefined)}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>Sign In →</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {draftProduct ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Review: {draftProduct.name}</Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity key={star} onPress={() => setRating(star)}>
                  <Ionicons
                    name={star <= rating ? 'star' : 'star-outline'}
                    size={26}
                    color={COLORS.gold500}
                  />
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              placeholder="Review Headline (Optional)"
              value={title}
              onChangeText={setTitle}
              style={styles.input}
            />
            <TextInput
              placeholder="Share gift quality, packaging & delivery experience..."
              value={comment}
              onChangeText={setComment}
              multiline
              style={[styles.input, { minHeight: 76 }]}
            />
            {feedback ? (
              <View style={[styles.msgBox, styles.msgErr]}>
                <Text style={[styles.msgText, { color: COLORS.rose700 }]}>{feedback}</Text>
              </View>
            ) : null}
            <View style={styles.row}>
              <TouchableOpacity
                onPress={() => void handleSubmitReview()}
                disabled={submitting}
                style={[styles.primaryBtn, { flex: 1 }]}
              >
                <Text style={styles.primaryBtnText}>
                  {submitting ? 'Submitting...' : 'Submit Review'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setDraftProduct(null)}
                style={styles.outlineBtn}
              >
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator color={COLORS.navy900} style={{ marginTop: 20 }} />
        ) : (
          <>
            {pending.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Rate Your Purchased Gifts ({pending.length})</Text>
                {pending.map((p) => {
                  const img = resolveMediaUrl(p.imageUrl);
                  return (
                    <View key={p.id} style={styles.reviewItemRow}>
                      {img ? (
                        <Image source={{ uri: img }} style={styles.thumb} />
                      ) : (
                        <View style={[styles.thumb, styles.thumbPlaceholder]}>
                          <Text style={styles.thumbText}>Gift</Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle} numberOfLines={2}>
                          {p.name}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => {
                          setDraftProduct(p);
                          setRating(5);
                          setTitle('');
                          setComment('');
                        }}
                        style={styles.goldBtnSmall}
                      >
                        <Text style={styles.goldBtnSmallText}>Write Review</Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>My Submitted Reviews ({reviews.length})</Text>
              {reviews.length === 0 ? (
                <Text style={styles.subText}>
                  You haven&apos;t reviewed any products yet. Open any product or purchased item to
                  rate it!
                </Text>
              ) : (
                reviews.map((r) => (
                  <View key={r.id} style={styles.reviewBlock}>
                    <View style={styles.rowBetween}>
                      <TouchableOpacity
                        onPress={() =>
                          navigation.navigate('ProductDetail', { slug: r.productSlug })
                        }
                        style={{ flex: 1 }}
                      >
                        <Text style={styles.itemTitle}>{r.productName}</Text>
                      </TouchableOpacity>
                      <Text style={styles.ratingBadge}>★ {r.rating}/5</Text>
                    </View>
                    {r.isVerifiedPurchase ? (
                      <Text style={styles.verifiedTag}>Verified Purchase ✓</Text>
                    ) : null}
                    {r.title ? <Text style={styles.reviewTitle}>{r.title}</Text> : null}
                    <Text style={styles.subText}>{r.comment}</Text>
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ============================================================================
// 4. OCCASION REMINDERS SCREEN
// ============================================================================

interface ReminderRow {
  id: string;
  eventType: string;
  personName: string;
  eventDate: string;
  remindDaysBefore: number;
}

export function RemindersScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'Reminders'>) {
  const user = useMobileAuthStore((s) => s.user);
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [personName, setPersonName] = useState('');
  const [eventType, setEventType] = useState<'BIRTHDAY' | 'ANNIVERSARY'>('BIRTHDAY');
  const [eventDate, setEventDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReminders = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    const res = await mobileApiFetch<ReminderRow[]>('/storefront/reminders');
    if (res.success && Array.isArray(res.data)) setReminders(res.data);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadReminders();
  }, [loadReminders]);

  async function handleAdd() {
    setErrorMsg(null);
    if (personName.trim().length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate.trim())) {
      setErrorMsg('Enter a name (2+ chars) and date in YYYY-MM-DD format.');
      return;
    }
    setSaving(true);
    try {
      const res = await mobileApiFetch('/storefront/reminders', {
        method: 'POST',
        body: JSON.stringify({
          eventType,
          personName: personName.trim(),
          eventDate: eventDate.trim(),
          remindDaysBefore: 3,
        }),
      });
      if (!res.success) {
        setErrorMsg(formatApiError(res.error, 'Could not save reminder.'));
        return;
      }
      setPersonName('');
      setEventDate('');
      await loadReminders();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    await mobileApiFetch(`/storefront/reminders/${id}`, { method: 'DELETE' });
    await loadReminders();
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.emptySub}>Sign in to save Birthday & Anniversary reminders.</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('Auth', undefined)}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>Sign In →</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Add Occasion Reminder</Text>
          <View style={styles.row}>
            {(['BIRTHDAY', 'ANNIVERSARY'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                onPress={() => setEventType(t)}
                style={[styles.typeBtn, eventType === t && styles.typeBtnActive]}
              >
                <Text style={[styles.typeBtnText, eventType === t && { color: COLORS.gold400 }]}>
                  {t}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            placeholder="Person Name (e.g. Mom, Ananya) *"
            value={personName}
            onChangeText={setPersonName}
            style={styles.input}
          />
          <TextInput
            placeholder="Event Date (YYYY-MM-DD, e.g. 2026-12-25) *"
            value={eventDate}
            onChangeText={setEventDate}
            style={styles.input}
          />
          {errorMsg ? (
            <View style={[styles.msgBox, styles.msgErr]}>
              <Text style={[styles.msgText, { color: COLORS.rose700 }]}>{errorMsg}</Text>
            </View>
          ) : null}
          <TouchableOpacity
            onPress={() => void handleAdd()}
            disabled={saving}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>
              {saving ? 'Saving...' : 'Save Reminder (3 days prior alert)'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Saved Reminders ({reminders.length})</Text>
          {loading ? (
            <ActivityIndicator color={COLORS.navy900} />
          ) : reminders.length === 0 ? (
            <Text style={styles.subText}>No reminders added yet.</Text>
          ) : (
            reminders.map((r) => (
              <View key={r.id} style={styles.reviewBlock}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>
                      {r.personName} · {r.eventType}
                    </Text>
                    <Text style={styles.subText}>
                      Date: {new Date(r.eventDate).toISOString().slice(0, 10)} · Alert{' '}
                      {r.remindDaysBefore}d before
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => void handleDelete(r.id)}
                    style={styles.deleteBtn}
                  >
                    <Text style={styles.deleteBtnText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: COLORS.cream,
    gap: 12,
  },
  scroll: {
    padding: 16,
    gap: 14,
    paddingBottom: 36,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  summaryStrip: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.navy900,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  statVal: { color: COLORS.gold400, fontSize: 18, fontWeight: '900' },
  statLabel: { color: COLORS.navy100, fontSize: 10, fontWeight: '700', marginTop: 2 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  subText: { fontSize: 12, color: COLORS.slate500, lineHeight: 18 },
  emptySub: { fontSize: 13, color: COLORS.slate500, textAlign: 'center' },
  fieldGroup: { gap: 4 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: COLORS.slate700 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.navy900,
    backgroundColor: COLORS.cream,
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  primaryBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  primaryBtnText: { color: COLORS.gold400, fontSize: 13, fontWeight: '800' },
  goldBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  goldBtnText: { color: COLORS.navy950, fontSize: 13, fontWeight: '900' },
  goldBtnSmall: {
    backgroundColor: COLORS.gold500,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  goldBtnSmallText: { color: COLORS.navy950, fontSize: 11, fontWeight: '800' },
  outlineBtn: {
    borderWidth: 1,
    borderColor: COLORS.navy900,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  outlineBtnText: { color: COLORS.navy900, fontSize: 12, fontWeight: '700' },
  deleteBtn: {
    borderWidth: 1,
    borderColor: COLORS.rose700,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  deleteBtnText: { color: COLORS.rose700, fontSize: 12, fontWeight: '700' },
  defaultPill: {
    backgroundColor: COLORS.emerald50,
    borderColor: COLORS.emerald700,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  defaultPillText: { color: COLORS.emerald700, fontSize: 10, fontWeight: '800' },
  stateSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: COLORS.cream,
  },
  stateValue: { fontSize: 13, fontWeight: '700', color: COLORS.navy900 },
  msgBox: { borderRadius: 10, padding: 10, borderWidth: 1 },
  msgOk: { backgroundColor: COLORS.emerald50, borderColor: COLORS.emerald700 },
  msgErr: { backgroundColor: COLORS.rose50, borderColor: COLORS.rose700 },
  msgText: { fontSize: 12, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(7,19,39,0.55)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    gap: 10,
  },
  stateOption: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8 },
  stateOptionActive: { backgroundColor: COLORS.gold50 },
  stateOptionText: { fontSize: 13, fontWeight: '600', color: COLORS.navy900 },
  starsRow: { flexDirection: 'row', gap: 10 },
  reviewItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  thumb: { width: 46, height: 46, borderRadius: 8 },
  thumbPlaceholder: {
    backgroundColor: COLORS.navy50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbText: { fontSize: 10, fontWeight: '700', color: COLORS.navy800 },
  itemTitle: { fontSize: 13, fontWeight: '700', color: COLORS.navy900 },
  reviewBlock: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
    gap: 4,
  },
  ratingBadge: { fontSize: 12, fontWeight: '800', color: COLORS.gold600 },
  verifiedTag: { fontSize: 10, fontWeight: '700', color: COLORS.emerald700 },
  reviewTitle: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  typeBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  typeBtnActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  typeBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.navy900 },
  inputLocked: { backgroundColor: COLORS.slate100, color: COLORS.slate500 },
  lockedTag: { fontSize: 10, fontWeight: '800', color: COLORS.gold700 },
  lockExplain: { fontSize: 11, color: COLORS.slate500, marginTop: 2 },
  pointsHint: { fontSize: 11, color: COLORS.slate500, textAlign: 'center', marginTop: -6 },
  pwToggleLink: { fontSize: 12, fontWeight: '800', color: COLORS.gold600 },
});
