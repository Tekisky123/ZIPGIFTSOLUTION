import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { formatApiError, mobileApiFetch } from '../lib/api';
import { useMobileAuthStore } from '../stores/auth-store';
import { useMobileCartStore } from '../stores/cart-store';
import { COLORS } from '../theme/colors';

export interface WheelSlice {
  id: string;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FLAT' | 'FREE_GIFT_WRAP';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount?: number | null;
}

function formatSliceBadge(slice: WheelSlice): string {
  if (slice.discountType === 'FREE_GIFT_WRAP') return 'FREE WRAP';
  if (slice.discountType === 'PERCENT') return `${slice.discountValue}% OFF`;
  return `₹${slice.discountValue} OFF`;
}

const SPIN_SESSION_KEY = 'gso_mobile_spin_session';
const SPIN_SEEN_KEY = 'gso_mobile_spin_seen';
const SLICE_COLORS = ['#0B1D3B', '#EAB308', '#15315E', '#CA8A04', '#0E2448', '#FACC15'];
const WHEEL_SIZE = 240;

async function getOrCreateSpinSessionKey(): Promise<string> {
  const existing = await AsyncStorage.getItem(SPIN_SESSION_KEY);
  if (existing) return existing;
  const fresh = `spin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await AsyncStorage.setItem(SPIN_SESSION_KEY, fresh);
  return fresh;
}

const FLOATING_ROUTES = new Set(['HomeTab', 'ShopTab']);

export function SpinOfferModal({ currentRoute }: { currentRoute?: string }) {
  const authHydrated = useMobileAuthStore((s) => s.hydrated);
  const apiBaseUrl = useMobileAuthStore((s) => s.apiBaseUrl);
  const appliedCouponCode = useMobileCartStore((s) => s.appliedCouponCode);
  const setAppliedCouponCode = useMobileCartStore((s) => s.setAppliedCouponCode);
  const open = useMobileCartStore((s) => s.spinModalOpen);
  const setOpen = useMobileCartStore((s) => s.setSpinModalOpen);

  const [slices, setSlices] = useState<WheelSlice[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [wonOffer, setWonOffer] = useState<WheelSlice | null>(null);
  const [alreadyClaimed, setAlreadyClaimed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rotationAnim = useRef(new Animated.Value(0)).current;
  const currentRotationRef = useRef(0);

  const loadWheel = useCallback(async () => {
    const res = await mobileApiFetch<WheelSlice[]>('/offers/wheel');
    if (res.success && Array.isArray(res.data)) {
      setSlices(res.data);
    }
  }, []);

  useEffect(() => {
    if (!authHydrated) return;
    void loadWheel();
  }, [authHydrated, apiBaseUrl, loadWheel]);

  const showFloating = Boolean(currentRoute && FLOATING_ROUTES.has(currentRoute));

  useEffect(() => {
    if (!authHydrated || slices.length === 0 || !showFloating) return;
    let active = true;
    AsyncStorage.getItem(SPIN_SEEN_KEY)
      .then((seen) => {
        if (!active || seen) return;
        const timer = setTimeout(() => {
          if (!active) return;
          void AsyncStorage.setItem(SPIN_SEEN_KEY, '1');
          setOpen(true);
        }, 4000);
        return () => clearTimeout(timer);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [authHydrated, slices.length, showFloating, setOpen]);

  async function handleSpin() {
    if (spinning || slices.length === 0) return;
    setError(null);
    setSpinning(true);

    try {
      const sessionKey = await getOrCreateSpinSessionKey();
      const res = await mobileApiFetch<{
        alreadyClaimed: boolean;
        wonIndex: number;
        coupon: WheelSlice;
      }>('/offers/spin', {
        method: 'POST',
        body: JSON.stringify({ sessionKey }),
      });

      if (!res.success || !res.data) {
        setError(formatApiError(res.error, 'Offer wheel unavailable right now.'));
        setSpinning(false);
        return;
      }

      const { wonIndex, coupon, alreadyClaimed: claimed } = res.data;
      const sliceAngle = 360 / slices.length;
      const targetCenter = wonIndex * sliceAngle + sliceAngle / 2;
      const desiredMod = (360 - targetCenter) % 360;
      const baseTurns = Math.ceil(currentRotationRef.current / 360) * 360 + 360 * 5;
      const finalRotation = baseTurns + desiredMod;

      Animated.timing(rotationAnim, {
        toValue: finalRotation,
        duration: 4200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }).start(() => {
        currentRotationRef.current = finalRotation;
        setSpinning(false);
        setAlreadyClaimed(Boolean(claimed));
        setWonOffer(coupon);
        setAppliedCouponCode(coupon.code);
      });
    } catch {
      setError('Unable to reach offer server right now.');
      setSpinning(false);
    }
  }

  async function handleCopyCode(code: string) {
    try {
      const clip = (globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } }).navigator?.clipboard;
      if (clip?.writeText) {
        await clip.writeText(code);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (slices.length === 0) return null;

  const sliceAngle = 360 / slices.length;
  const spinDeg = rotationAnim.interpolate({
    inputRange: [0, 36000],
    outputRange: ['0deg', '36000deg'],
  });

  return (
    <>
      {showFloating && !open ? (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => {
            void AsyncStorage.setItem(SPIN_SEEN_KEY, '1');
            setOpen(true);
          }}
          style={styles.floatingPill}
        >
          <Ionicons name="gift" size={15} color={COLORS.gold400} />
          <Text style={styles.floatingPillText}>
            {appliedCouponCode ? `Offer: ${appliedCouponCode}` : 'Spin & Win Offer'}
          </Text>
        </TouchableOpacity>
      ) : null}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <TouchableOpacity
              onPress={() => setOpen(false)}
              style={styles.closeBtn}
              accessibilityLabel="Close offer wheel"
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>

            <ScrollView
              contentContainerStyle={styles.modalScroll}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.badge}>
                <Text style={styles.badgeText}>GIFTSOLUTIONONLINE EXCLUSIVE</Text>
              </View>
              <Text style={styles.title}>Spin &amp; Unlock Your Gift Offer</Text>
              <Text style={styles.subtitle}>
                Spin to win instant savings or free luxury wrapping — auto-applied at checkout!
              </Text>

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <View style={styles.wheelStage}>
                <View style={styles.pointer} />
                <Animated.View
                  style={[
                    styles.wheelOuter,
                    { transform: [{ rotate: spinDeg }] },
                  ]}
                >
                  {slices.map((s, idx) => {
                    const bg = SLICE_COLORS[idx % SLICE_COLORS.length]!;
                    const isGold = idx % 2 === 1;
                    const midAngle = idx * sliceAngle + sliceAngle / 2;
                    return (
                      <View
                        key={s.id}
                        style={[
                          styles.spokeWrap,
                          { transform: [{ rotate: `${midAngle}deg` }] },
                        ]}
                      >
                        <View
                          style={[
                            styles.slicePill,
                            {
                              backgroundColor: bg,
                              borderColor: isGold ? COLORS.navy900 : COLORS.gold400,
                            },
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.sliceCode,
                              { color: isGold ? COLORS.navy950 : COLORS.gold100 },
                            ]}
                          >
                            {formatSliceBadge(s)}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                  <View style={styles.wheelCenter}>
                    <Text style={styles.wheelCenterText}>SPIN</Text>
                  </View>
                </Animated.View>
              </View>

              {wonOffer ? (
                <View style={styles.wonCard}>
                  <Text style={styles.wonEyebrow}>
                    {alreadyClaimed
                      ? 'YOUR CLAIMED SPIN OFFER (24H)'
                      : 'CONGRATULATIONS! YOU WON'}
                  </Text>
                  <Text style={styles.wonTitle}>{wonOffer.title}</Text>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => void handleCopyCode(wonOffer.code)}
                    style={styles.wonCodePill}
                    accessibilityLabel="Copy coupon code"
                  >
                    <Text selectable style={styles.wonCodeText}>
                      {wonOffer.code}
                    </Text>
                    <Ionicons
                      name={copied ? 'checkmark' : 'copy-outline'}
                      size={16}
                      color={COLORS.navy950}
                    />
                    {copied ? <Text style={styles.copiedText}>Copied</Text> : null}
                  </TouchableOpacity>
                  <Text style={styles.wonMeta}>
                    Auto-saved for Checkout (Min. order ₹{wonOffer.minOrderAmount}).
                  </Text>
                  <TouchableOpacity onPress={() => setOpen(false)} style={styles.spinBtn}>
                    <Text style={styles.spinBtnText}>Use Offer &amp; Continue Shopping →</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  disabled={spinning}
                  onPress={() => void handleSpin()}
                  style={[styles.spinBtn, spinning && { opacity: 0.65 }]}
                >
                  <Text style={styles.spinBtnText}>
                    {spinning ? 'Spinning the Wheel...' : 'Spin Now & Win →'}
                  </Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  floatingPill: {
    position: 'absolute',
    right: 14,
    bottom: 72,
    zIndex: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: COLORS.gold500,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  floatingPillText: {
    color: COLORS.gold400,
    fontSize: 12,
    fontWeight: '800',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 39, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    backgroundColor: COLORS.navy900,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: COLORS.gold500,
    padding: 20,
  },
  modalScroll: {
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 6,
  },
  closeBtn: {
    position: 'absolute',
    right: 14,
    top: 14,
    zIndex: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
  badge: {
    backgroundColor: 'rgba(234, 179, 8, 0.18)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.45)',
  },
  badgeText: {
    color: COLORS.gold400,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  title: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 8,
  },
  subtitle: {
    color: COLORS.navy100,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  errorBox: {
    marginTop: 10,
    width: '100%',
    backgroundColor: 'rgba(190, 18, 60, 0.25)',
    borderWidth: 1,
    borderColor: COLORS.rose700,
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    color: COLORS.rose50,
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '600',
  },
  wheelStage: {
    marginTop: 16,
    width: WHEEL_SIZE + 16,
    height: WHEEL_SIZE + 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointer: {
    position: 'absolute',
    top: 0,
    zIndex: 20,
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 18,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: COLORS.gold400,
  },
  wheelOuter: {
    width: WHEEL_SIZE,
    height: WHEEL_SIZE,
    borderRadius: WHEEL_SIZE / 2,
    backgroundColor: COLORS.navy950,
    borderWidth: 5,
    borderColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  spokeWrap: {
    position: 'absolute',
    width: WHEEL_SIZE,
    height: WHEEL_SIZE,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 14,
  },
  slicePill: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 92,
  },
  sliceCode: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  wheelCenter: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.navy950,
    borderWidth: 3,
    borderColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  wheelCenterText: {
    color: COLORS.gold400,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  wonCard: {
    marginTop: 16,
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.gold400,
    padding: 14,
    alignItems: 'center',
    gap: 6,
  },
  wonEyebrow: {
    color: COLORS.gold400,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  wonTitle: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'center',
  },
  wonCodePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.gold500,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  copiedText: {
    color: COLORS.navy950,
    fontSize: 11,
    fontWeight: '800',
  },
  wonCodeText: {
    color: COLORS.navy950,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  wonMeta: {
    color: COLORS.navy100,
    fontSize: 11,
    textAlign: 'center',
  },
  spinBtn: {
    marginTop: 14,
    width: '100%',
    backgroundColor: COLORS.gold500,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  spinBtnText: {
    color: COLORS.navy950,
    fontSize: 14,
    fontWeight: '900',
  },
});
