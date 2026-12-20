import { useState } from 'react';
import {
  Image,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveMediaUrl } from '../lib/api';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';

export interface BillOrderItem {
  skuSnapshot?: string | null;
  productNameSnapshot: string;
  quantity: string | number;
  unitMrp?: string | number | null;
  unitSellingPrice?: string | number | null;
  discountAmount?: string | number | null;
  cgstAmount?: string | number | null;
  sgstAmount?: string | number | null;
  igstAmount?: string | number | null;
  lineTotal: string | number;
  giftWrapFee?: string | number | null;
  giftMessage?: string | null;
  customNameText?: string | null;
  variant?: {
    product?: {
      images?: Array<{ url: string }>;
    } | null;
  } | null;
}

export interface BillOrderSummary {
  orderNumber: string;
  status: string;
  paymentMode?: string | null;
  paymentStatus?: string | null;
  createdAt?: string | null;
  subtotal?: string | number | null;
  discountTotal?: string | number | null;
  couponCode?: string | null;
  giftWrapTotal?: string | number | null;
  shippingFee?: string | number | null;
  cgstTotal?: string | number | null;
  sgstTotal?: string | number | null;
  igstTotal?: string | number | null;
  grandTotal: string | number;
  guestPhone?: string | null;
  invoice?: { invoiceNumber: string; issuedAt?: string | null } | null;
  shippingAddress?: {
    recipientName?: string;
    phone?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
  } | null;
  items?: BillOrderItem[];
}

function toNum(v: string | number | null | undefined): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function OrderBillCard({
  order,
  lookupPhone,
}: {
  order: BillOrderSummary;
  lookupPhone?: string;
}) {
  const apiBaseUrl = useMobileAuthStore((s) => s.apiBaseUrl);
  const accessToken = useMobileAuthStore((s) => s.accessToken);
  const userPhone = useMobileAuthStore((s) => s.user?.phone);

  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const items = order.items ?? [];
  const subtotal = toNum(order.subtotal);
  const giftWrapTotal = toNum(order.giftWrapTotal);
  const shippingFee = toNum(order.shippingFee);
  const discountTotal = toNum(order.discountTotal);
  const cgstTotal = toNum(order.cgstTotal);
  const sgstTotal = toNum(order.sgstTotal);
  const igstTotal = toNum(order.igstTotal);
  const totalGst = Number((cgstTotal + sgstTotal + igstTotal).toFixed(2));
  const grandTotal = toNum(order.grandTotal);

  const mrpSavings = items.reduce((sum, item) => {
    const qty = toNum(item.quantity);
    const mrp = toNum(item.unitMrp);
    const sell = toNum(item.unitSellingPrice);
    if (mrp > sell && sell > 0) {
      return sum + (mrp - sell) * qty;
    }
    return sum;
  }, 0);

  const freeDeliverySavings = order.shippingFee !== undefined && order.shippingFee !== null && shippingFee === 0 ? 79 : 0;
  const totalSavings = Number((mrpSavings + discountTotal + freeDeliverySavings).toFixed(2));

  const addr = order.shippingAddress;
  const effectivePhone = (lookupPhone || order.guestPhone || addr?.phone || userPhone || '')
    .replace(/\D/g, '')
    .slice(-10);

  async function handleDownloadBillPdf() {
    setPdfError(null);
    const qs = effectivePhone ? `?phone=${encodeURIComponent(effectivePhone)}` : '';
    const url = `${apiBaseUrl}/storefront/track/${encodeURIComponent(order.orderNumber)}/invoice.pdf${qs}`;

    if (Platform.OS === 'web') {
      setDownloading(true);
      try {
        const headers: Record<string, string> = {};
        if (accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        }
        const res = await fetch(url, { headers });
        if (!res.ok) {
          setPdfError(`Unable to generate bill PDF (status ${res.status}).`);
          return;
        }
        const blob = await res.blob();
        const win = globalThis as unknown as {
          URL?: { createObjectURL?: (b: Blob) => string; revokeObjectURL?: (u: string) => void };
          open?: (u: string, target?: string) => void;
          document?: {
            createElement?: (tag: string) => {
              href: string;
              download: string;
              click: () => void;
            };
          };
        };
        const blobUrl = win.URL?.createObjectURL?.(blob);
        if (blobUrl) {
          if (win.open) {
            win.open(blobUrl, '_blank');
          } else if (win.document?.createElement) {
            const a = win.document.createElement('a');
            a.href = blobUrl;
            a.download = `bill-${order.orderNumber}.pdf`;
            a.click();
          }
          setTimeout(() => win.URL?.revokeObjectURL?.(blobUrl), 60_000);
          return;
        }
      } catch {
        setPdfError('Could not download PDF bill. Check server connection.');
        return;
      } finally {
        setDownloading(false);
      }
    }

    try {
      await Linking.openURL(url);
    } catch {
      setPdfError('Unable to open PDF viewer on this device.');
    }
  }

  const savingsParts: string[] = [];
  if (mrpSavings > 0) savingsParts.push(`₹${mrpSavings.toFixed(0)} MRP discount`);
  if (discountTotal > 0) {
    savingsParts.push(
      order.couponCode
        ? `₹${discountTotal.toFixed(2)} via ${order.couponCode}`
        : `₹${discountTotal.toFixed(2)} offer discount`,
    );
  }
  if (freeDeliverySavings > 0) savingsParts.push('₹79 Free Delivery');

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>ORDER BILL &amp; SAVINGS SUMMARY</Text>
          <Text selectable style={styles.title}>
            Bill · {order.invoice?.invoiceNumber ?? order.orderNumber}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => void handleDownloadBillPdf()}
          disabled={downloading}
          style={[styles.pdfBtn, downloading && { opacity: 0.6 }]}
        >
          <Text style={styles.pdfBtnText}>
            {downloading ? 'Loading...' : 'Download Bill PDF ↓'}
          </Text>
        </TouchableOpacity>
      </View>

      {pdfError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{pdfError}</Text>
        </View>
      ) : null}

      <View style={styles.metaGrid}>
        <Text style={styles.metaText}>
          Order ID: <Text style={styles.metaStrong}>{order.orderNumber}</Text>
          {order.createdAt ? ` · ${new Date(order.createdAt).toLocaleString()}` : ''}
        </Text>
        <Text style={styles.metaText}>
          Payment: <Text style={styles.metaStrong}>{order.paymentMode ?? 'ONLINE'}</Text>
          {order.paymentStatus ? ` (${order.paymentStatus})` : ''}
        </Text>
        {addr?.line1 ? (
          <Text style={styles.metaText}>
            Deliver To:{' '}
            <Text style={styles.metaStrong}>
              {addr.recipientName ? `${addr.recipientName}, ` : ''}
              {addr.line1}
              {addr.line2 ? `, ${addr.line2}` : ''}
              {addr.city ? `, ${addr.city}` : ''}
              {addr.state ? `, ${addr.state}` : ''}
              {addr.pincode ? ` - ${addr.pincode}` : ''}
            </Text>
          </Text>
        ) : null}
      </View>

      {items.length > 0 ? (
        <View style={styles.itemsSection}>
          <Text style={styles.sectionHeading}>Purchased Items ({items.length})</Text>
          {items.map((it, idx) => {
            const qty = toNum(it.quantity);
            const mrp = toNum(it.unitMrp);
            const sell = toNum(it.unitSellingPrice);
            const wrapFee = toNum(it.giftWrapFee);
            const thumbUrl = resolveMediaUrl(it.variant?.product?.images?.[0]?.url);
            return (
              <View key={`${it.productNameSnapshot}-${idx}`} style={styles.itemRow}>
                <View style={styles.itemThumbBox}>
                  {thumbUrl ? (
                    <Image source={{ uri: thumbUrl }} style={styles.itemThumb} resizeMode="cover" />
                  ) : (
                    <Ionicons name="gift-outline" size={18} color={COLORS.navy700} />
                  )}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.itemName}>{it.productNameSnapshot}</Text>
                  <Text style={styles.itemSub}>
                    Qty: {qty}
                    {sell > 0 ? ` × ₹${sell.toFixed(2)}` : ''}
                    {it.skuSnapshot ? ` · SKU: ${it.skuSnapshot}` : ''}
                  </Text>
                  {mrp > sell && sell > 0 ? (
                    <Text style={styles.itemMrpSave}>
                      MRP ₹{(mrp * qty).toFixed(2)} · Saved ₹{((mrp - sell) * qty).toFixed(2)}
                    </Text>
                  ) : null}
                  {wrapFee > 0 ? (
                    <Text style={styles.itemExtra}>Gift Wrap: +₹{wrapFee.toFixed(2)}</Text>
                  ) : null}
                  {it.customNameText ? (
                    <Text style={styles.itemExtra}>Name: {it.customNameText}</Text>
                  ) : null}
                  {it.giftMessage ? (
                    <Text style={styles.itemExtra}>Note: {it.giftMessage}</Text>
                  ) : null}
                </View>
                <Text style={styles.itemTotal}>₹{toNum(it.lineTotal).toFixed(2)}</Text>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={styles.totalsSection}>
        {subtotal > 0 ? (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Items Subtotal</Text>
            <Text style={styles.totalValue}>₹{subtotal.toFixed(2)}</Text>
          </View>
        ) : null}
        {giftWrapTotal > 0 ? (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Gift Wrapping</Text>
            <Text style={styles.totalValue}>₹{giftWrapTotal.toFixed(2)}</Text>
          </View>
        ) : null}
        {order.shippingFee !== undefined && order.shippingFee !== null ? (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Delivery Fee</Text>
            <Text
              style={[
                styles.totalValue,
                shippingFee === 0 && { color: COLORS.emerald700 },
              ]}
            >
              {shippingFee === 0 ? 'FREE (Saved ₹79)' : `₹${shippingFee.toFixed(2)}`}
            </Text>
          </View>
        ) : null}
        {discountTotal > 0 || order.couponCode ? (
          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, { color: COLORS.emerald700, fontWeight: '700' }]}>
              Offer Applied {order.couponCode ? `(${order.couponCode})` : ''}
            </Text>
            <Text style={[styles.totalValue, { color: COLORS.emerald700 }]}>
              −₹{discountTotal.toFixed(2)}
            </Text>
          </View>
        ) : null}
        {totalGst > 0 ? (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>
              GST Included (
              {igstTotal > 0
                ? `IGST ₹${igstTotal.toFixed(2)}`
                : `CGST ₹${cgstTotal.toFixed(2)} + SGST ₹${sgstTotal.toFixed(2)}`}
              )
            </Text>
            <Text style={styles.totalValue}>₹{totalGst.toFixed(2)}</Text>
          </View>
        ) : null}
        <View style={[styles.totalRow, styles.grandRow]}>
          <Text style={styles.grandLabel}>Net Bill Total</Text>
          <Text style={styles.grandValue}>₹{grandTotal.toFixed(2)}</Text>
        </View>
      </View>

      {totalSavings > 0 ? (
        <View style={styles.savingsBanner}>
          <Text style={styles.savingsTitle}>
            You Saved ₹{totalSavings.toFixed(2)} on this Order!
          </Text>
          {savingsParts.length > 0 ? (
            <Text style={styles.savingsDetail}>{savingsParts.join(' + ')}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.gold600,
    letterSpacing: 0.7,
  },
  title: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.navy900,
    marginTop: 2,
  },
  pdfBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pdfBtnText: {
    color: COLORS.gold400,
    fontSize: 11,
    fontWeight: '800',
  },
  errorBox: {
    backgroundColor: COLORS.rose50,
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.rose700,
  },
  errorText: { fontSize: 11, fontWeight: '700', color: COLORS.rose700 },
  metaGrid: {
    backgroundColor: COLORS.cream,
    borderRadius: 10,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  metaText: { fontSize: 11, color: COLORS.slate700 },
  metaStrong: { fontWeight: '700', color: COLORS.navy900 },
  itemsSection: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate100,
    paddingTop: 10,
  },
  sectionHeading: { fontSize: 13, fontWeight: '800', color: COLORS.navy900 },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
  },
  itemName: { fontSize: 13, fontWeight: '700', color: COLORS.navy900 },
  itemSub: { fontSize: 11, color: COLORS.slate500 },
  itemMrpSave: { fontSize: 11, fontWeight: '700', color: COLORS.emerald700 },
  itemExtra: { fontSize: 11, color: COLORS.gold700 },
  itemTotal: { fontSize: 13, fontWeight: '800', color: COLORS.navy900 },
  itemThumbBox: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: COLORS.navy50,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemThumb: { width: '100%', height: '100%' },
  totalsSection: {
    gap: 6,
    paddingTop: 4,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  totalLabel: { fontSize: 12, color: COLORS.slate500, flex: 1 },
  totalValue: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  grandRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
    paddingTop: 8,
    marginTop: 4,
  },
  grandLabel: { fontSize: 15, fontWeight: '900', color: COLORS.navy900 },
  grandValue: { fontSize: 17, fontWeight: '900', color: COLORS.navy900 },
  savingsBanner: {
    backgroundColor: COLORS.emerald50,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.emerald700,
    gap: 3,
  },
  savingsTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: COLORS.emerald700,
  },
  savingsDetail: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.navy900,
  },
});
