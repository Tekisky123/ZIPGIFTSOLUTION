import { Image, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CustomerTabParamList, RootStackParamList } from '../navigation/types';
import { useMobileCartStore } from '../stores/cart-store';
import { COLORS } from '../theme/colors';

type Props = CompositeScreenProps<
  BottomTabScreenProps<CustomerTabParamList, 'CartTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

export function CartScreen({ navigation }: Props) {
  const items = useMobileCartStore((s) => s.items);
  const appliedCouponCode = useMobileCartStore((s) => s.appliedCouponCode);
  const setSpinModalOpen = useMobileCartStore((s) => s.setSpinModalOpen);
  const updateQty = useMobileCartStore((s) => s.updateQty);
  const toggleGiftWrap = useMobileCartStore((s) => s.toggleGiftWrap);
  const removeItem = useMobileCartStore((s) => s.removeItem);

  const subtotal = items.reduce(
    (sum, i) =>
      sum + i.unitPrice * i.quantity + (i.giftWrapRequired ? (i.giftWrapFee ?? 49) * i.quantity : 0),
    0,
  );
  const shippingFee = subtotal === 0 || subtotal >= 999 ? 0 : 79;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Your Gift Bag ({items.length})</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {items.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Your bag is empty</Text>
            <Text style={styles.emptySub}>Add gifts or custom hampers to place your order.</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('ShopTab', undefined)}
              style={styles.shopBtn}
            >
              <Text style={styles.shopBtnText}>Browse Gift Shop →</Text>
            </TouchableOpacity>
          </View>
        ) : (
          items.map((item) => {
            const wrapPerQty = item.giftWrapFee ?? 49;
            return (
              <View key={item.variantId} style={styles.card}>
                <View style={styles.row}>
                  {item.imageUrl ? (
                    <Image source={{ uri: item.imageUrl }} style={styles.thumb} />
                  ) : (
                    <View style={[styles.thumb, styles.thumbPlaceholder]}>
                      <Text style={styles.thumbText}>Gift</Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{item.productName}</Text>
                    <Text style={styles.meta}>
                      {item.variantName} · ₹{item.unitPrice}
                    </Text>
                    {item.customNameText ? (
                      <Text style={styles.note} numberOfLines={1}>
                        Name: {item.customNameText}
                      </Text>
                    ) : null}
                    {item.giftMessage ? (
                      <Text style={styles.note} numberOfLines={2}>
                        Note: {item.giftMessage}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.controlsRow}>
                  <View style={styles.qtyControl}>
                    <TouchableOpacity
                      onPress={() => updateQty(item.variantId, item.quantity - 1)}
                      style={styles.qtyBtn}
                    >
                      <Text style={styles.qtyText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.qtyVal}>{item.quantity}</Text>
                    <TouchableOpacity
                      onPress={() => updateQty(item.variantId, item.quantity + 1)}
                      style={styles.qtyBtn}
                    >
                      <Text style={styles.qtyText}>+</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.wrapControl}>
                    <Text style={styles.wrapLabel}>Wrap +₹{wrapPerQty}</Text>
                    <Switch
                      value={item.giftWrapRequired}
                      onValueChange={() => toggleGiftWrap(item.variantId)}
                    />
                  </View>

                  <TouchableOpacity onPress={() => removeItem(item.variantId)}>
                    <Text style={styles.removeText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

        {items.length > 0 ? (
          <>
            <View style={styles.shippingHint}>
              <Text style={styles.shippingHintText}>
                {subtotal >= 999
                  ? 'You unlocked FREE delivery on this order!'
                  : `Add ₹${999 - subtotal} more for FREE delivery (currently ₹${shippingFee}).`}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setSpinModalOpen(true)}
              style={styles.offerBar}
            >
              <Text style={styles.offerBarText}>
                {appliedCouponCode
                  ? `Spinner Offer Applied: ${appliedCouponCode} (Tap to view)`
                  : 'Spin & Win Exclusive Gift Offer →'}
              </Text>
            </TouchableOpacity>
          </>
        ) : null}
      </ScrollView>

      {items.length > 0 ? (
        <View style={styles.footer}>
          <View>
            <Text style={styles.totalLabel}>
              Bag Total {shippingFee === 0 ? '(Free Shipping)' : `(+₹${shippingFee} Delivery)`}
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
  header: { backgroundColor: COLORS.navy900, padding: 16 },
  headerTitle: { color: COLORS.white, fontSize: 18, fontWeight: '800' },
  scroll: { padding: 14, paddingBottom: 32, gap: 12 },
  emptyBox: {
    marginTop: 40,
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: COLORS.navy900 },
  emptySub: { fontSize: 12, color: COLORS.slate500, marginTop: 4, textAlign: 'center' },
  shopBtn: {
    marginTop: 16,
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  shopBtnText: { color: COLORS.gold400, fontWeight: '800', fontSize: 13 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  row: { flexDirection: 'row', gap: 10 },
  thumb: { width: 58, height: 58, borderRadius: 10 },
  thumbPlaceholder: {
    backgroundColor: COLORS.navy50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbText: { color: COLORS.navy800, fontSize: 11, fontWeight: '700' },
  name: { fontSize: 14, fontWeight: '700', color: COLORS.navy900 },
  meta: { fontSize: 12, color: COLORS.slate500, marginTop: 2 },
  note: { fontSize: 11, color: COLORS.gold700, marginTop: 3 },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.slate100,
    paddingTop: 8,
  },
  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: { fontWeight: '800', color: COLORS.navy900 },
  qtyVal: { fontWeight: '800', color: COLORS.navy900 },
  wrapControl: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  wrapLabel: { fontSize: 11, color: COLORS.slate700 },
  removeText: { fontSize: 12, color: COLORS.rose700, fontWeight: '700' },
  shippingHint: {
    backgroundColor: COLORS.gold50,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    borderRadius: 10,
    padding: 10,
  },
  shippingHintText: { fontSize: 12, fontWeight: '700', color: COLORS.navy900, textAlign: 'center' },
  offerBar: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    alignItems: 'center',
  },
  offerBarText: { fontSize: 12, fontWeight: '800', color: COLORS.gold400 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
    padding: 14,
  },
  totalLabel: { fontSize: 11, color: COLORS.slate500 },
  totalVal: { fontSize: 19, fontWeight: '900', color: COLORS.navy900 },
  checkoutBtn: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },
  checkoutText: { color: COLORS.gold400, fontWeight: '800', fontSize: 13 },
});
