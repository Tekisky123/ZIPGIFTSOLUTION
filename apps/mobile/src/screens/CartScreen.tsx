import {
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { CustomerTabParamList, RootStackParamList } from '../navigation/types';
import { useMobileCartStore } from '../stores/cart-store';
import { COLORS } from '../theme/colors';

type Props = CompositeScreenProps<
  BottomTabScreenProps<CustomerTabParamList, 'CartTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

export function CartScreen({ navigation }: Props) {
  const { width } = useWindowDimensions();
  const isWide = width >= 840;
  const items = useMobileCartStore((s) => s.items);
  const appliedCouponCode = useMobileCartStore((s) => s.appliedCouponCode);
  const setSpinModalOpen = useMobileCartStore((s) => s.setSpinModalOpen);
  const updateQty = useMobileCartStore((s) => s.updateQty);
  const toggleGiftWrap = useMobileCartStore((s) => s.toggleGiftWrap);
  const removeItem = useMobileCartStore((s) => s.removeItem);

  const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce(
    (sum, i) =>
      sum + i.unitPrice * i.quantity + (i.giftWrapRequired ? (i.giftWrapFee ?? 49) * i.quantity : 0),
    0,
  );
  const shippingFee = subtotal === 0 || subtotal >= 999 ? 0 : 79;
  const progressPct = Math.min(100, Math.round((subtotal / 999) * 100));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Your Gift Bag ({totalQty})</Text>
        {items.length > 0 ? (
          <Text style={styles.headerSub}>Subtotal ₹{subtotal}</Text>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={[styles.scroll, isWide && styles.scrollWide]}>
        {items.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="bag-handle-outline" size={34} color={COLORS.navy900} />
            </View>
            <Text style={styles.emptyTitle}>Your GiftSolution bag is empty</Text>
            <Text style={styles.emptySub}>
              Explore ready-to-ship gifts or mix multiple products into a custom hamper with fastest
              delivery.
            </Text>
            <View style={styles.emptyActions}>
              <TouchableOpacity
                onPress={() => navigation.navigate('ShopTab', undefined)}
                style={styles.shopBtn}
              >
                <Text style={styles.shopBtnText}>Browse Gift Shop →</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('CustomTab', { initialMode: 'hamper' })}
                style={styles.customEmptyBtn}
              >
                <Text style={styles.customEmptyText}>Build Custom Hamper</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            {/* Amazon-Style Top Subtotal & Free Delivery Progress Bar */}
            <View style={styles.subtotalCard}>
              <View style={styles.subtotalTopRow}>
                <Text style={styles.subtotalLabel}>Bag Subtotal ({totalQty} items):</Text>
                <Text style={styles.subtotalValue}>₹{subtotal}</Text>
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${progressPct}%`,
                      backgroundColor: subtotal >= 999 ? COLORS.emerald700 : COLORS.gold500,
                    },
                  ]}
                />
              </View>

              <View style={styles.shippingRow}>
                <Ionicons
                  name={subtotal >= 999 ? 'checkmark-circle' : 'information-circle-outline'}
                  size={15}
                  color={subtotal >= 999 ? COLORS.emerald700 : COLORS.gold700}
                />
                <Text
                  style={[
                    styles.shippingText,
                    { color: subtotal >= 999 ? COLORS.emerald700 : COLORS.navy900 },
                  ]}
                >
                  {subtotal >= 999
                    ? 'Your order qualifies for FREE Fastest Delivery!'
                    : `Add ₹${999 - subtotal} more to unlock FREE Delivery (currently ₹${shippingFee}).`}
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => navigation.navigate('Checkout')}
                style={styles.topCheckoutBtn}
              >
                <Text style={styles.topCheckoutText}>
                  Proceed to Buy ({totalQty} item{totalQty > 1 ? 's' : ''}) →
                </Text>
              </TouchableOpacity>
            </View>

            {/* Cart Item Cards */}
            {items.map((item) => {
              const wrapPerQty = item.giftWrapFee ?? 49;
              const lineTotal =
                item.unitPrice * item.quantity +
                (item.giftWrapRequired ? wrapPerQty * item.quantity : 0);
              return (
                <View key={item.variantId} style={styles.card}>
                  <View style={styles.row}>
                    {item.imageUrl ? (
                      <Image source={{ uri: item.imageUrl }} style={styles.thumb} resizeMode="cover" />
                    ) : (
                      <View style={[styles.thumb, styles.thumbPlaceholder]}>
                        <Ionicons name="gift-outline" size={22} color={COLORS.navy700} />
                      </View>
                    )}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.name} numberOfLines={2}>
                        {item.productName}
                      </Text>
                      <Text style={styles.meta}>
                        {item.variantName} · ₹{item.unitPrice} each
                      </Text>
                      <Text style={styles.inStockMini}>In Stock · Fastest Delivery</Text>
                      {item.customNameText ? (
                        <Text style={styles.note} numberOfLines={1}>
                          Custom: {item.customNameText}
                        </Text>
                      ) : null}
                      {item.giftMessage ? (
                        <Text style={styles.note} numberOfLines={2}>
                          Note: {item.giftMessage}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.linePrice}>₹{lineTotal}</Text>
                  </View>

                  <View style={styles.controlsRow}>
                    <View style={styles.qtyControl}>
                      <TouchableOpacity
                        onPress={() => updateQty(item.variantId, item.quantity - 1)}
                        style={styles.qtyBtn}
                        accessibilityLabel={`Decrease ${item.productName}`}
                      >
                        <Ionicons
                          name={item.quantity === 1 ? 'trash-outline' : 'remove'}
                          size={14}
                          color={COLORS.navy900}
                        />
                      </TouchableOpacity>
                      <Text style={styles.qtyVal}>{item.quantity}</Text>
                      <TouchableOpacity
                        onPress={() => updateQty(item.variantId, item.quantity + 1)}
                        style={styles.qtyBtn}
                        accessibilityLabel={`Increase ${item.productName}`}
                      >
                        <Ionicons name="add" size={14} color={COLORS.navy900} />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.wrapControl}>
                      <Text style={styles.wrapLabel}>Wrap +₹{wrapPerQty}</Text>
                      <Switch
                        value={item.giftWrapRequired}
                        onValueChange={() => toggleGiftWrap(item.variantId)}
                        trackColor={{ false: COLORS.slate200, true: COLORS.gold500 }}
                      />
                    </View>

                    <TouchableOpacity
                      onPress={() => removeItem(item.variantId)}
                      style={styles.deleteChip}
                    >
                      <Text style={styles.removeText}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}

            {/* Spin & Win Offer Strip */}
            <TouchableOpacity
              onPress={() => setSpinModalOpen(true)}
              style={styles.offerBar}
            >
              <Ionicons name="trophy" size={16} color={COLORS.gold400} />
              <Text style={styles.offerBarText}>
                {appliedCouponCode
                  ? `Spinner Coupon Applied: ${appliedCouponCode} (Tap to inspect)`
                  : 'Spin & Win Exclusive Discount Coupon →'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {items.length > 0 ? (
        <View style={styles.footer}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.totalLabel} numberOfLines={1}>
              Bag Total {shippingFee === 0 ? '(Free Delivery)' : `(+₹${shippingFee} Delivery)`}
            </Text>
            <Text style={styles.totalVal}>₹{subtotal + shippingFee}</Text>
          </View>
          <TouchableOpacity
            onPress={() => navigation.navigate('Checkout')}
            style={styles.checkoutBtn}
          >
            <Text style={styles.checkoutText}>Proceed to Checkout →</Text>
          </TouchableOpacity>
        </View>
      ) : null}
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
  headerTitle: { color: COLORS.white, fontSize: 18, fontWeight: '800' },
  headerSub: { color: COLORS.gold400, fontSize: 13, fontWeight: '800' },
  scroll: { padding: 14, paddingBottom: 32, gap: 12, width: '100%' },
  scrollWide: { maxWidth: 880, alignSelf: 'center' },

  emptyBox: {
    marginTop: 28,
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 26,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 8,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.gold50,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 17, fontWeight: '900', color: COLORS.navy900 },
  emptySub: {
    fontSize: 12,
    color: COLORS.slate500,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 320,
  },
  emptyActions: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  shopBtn: {
    minWidth: 196,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.gold500,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 11,
  },
  shopBtnText: { color: COLORS.navy950, fontWeight: '900', fontSize: 13 },
  customEmptyBtn: {
    minWidth: 196,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 11,
  },
  customEmptyText: { color: COLORS.gold400, fontWeight: '800', fontSize: 13 },

  subtotalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  subtotalTopRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  subtotalLabel: { fontSize: 13, fontWeight: '700', color: COLORS.slate700 },
  subtotalValue: { fontSize: 20, fontWeight: '900', color: COLORS.navy900 },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.slate100,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 4 },
  shippingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shippingText: { flex: 1, fontSize: 11, fontWeight: '700', lineHeight: 16 },
  topCheckoutBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  topCheckoutText: { color: COLORS.navy950, fontSize: 14, fontWeight: '900' },

  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  thumb: {
    width: 68,
    height: 68,
    borderRadius: 10,
    backgroundColor: COLORS.navy50,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  thumbPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 14, fontWeight: '800', color: COLORS.navy900 },
  meta: { fontSize: 11, color: COLORS.slate500, marginTop: 2 },
  inStockMini: { fontSize: 10, fontWeight: '700', color: COLORS.emerald700, marginTop: 2 },
  note: { fontSize: 11, color: COLORS.gold700, marginTop: 3 },
  linePrice: { fontSize: 15, fontWeight: '900', color: COLORS.navy900 },

  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate100,
    paddingTop: 10,
  },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.gold500,
    borderRadius: 10,
    backgroundColor: COLORS.cream,
    overflow: 'hidden',
  },
  qtyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyVal: { fontWeight: '900', color: COLORS.navy900, minWidth: 22, textAlign: 'center', fontSize: 13 },
  wrapControl: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  wrapLabel: { fontSize: 11, fontWeight: '700', color: COLORS.slate700 },
  deleteChip: {
    backgroundColor: COLORS.rose50,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  removeText: { fontSize: 11, color: COLORS.rose700, fontWeight: '800' },

  offerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.navy900,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  offerBarText: { fontSize: 12, fontWeight: '800', color: COLORS.gold400 },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  totalLabel: { fontSize: 11, color: COLORS.slate500 },
  totalVal: { fontSize: 20, fontWeight: '900', color: COLORS.navy900 },
  checkoutBtn: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  checkoutText: { color: COLORS.gold400, fontWeight: '900', fontSize: 13 },
});
