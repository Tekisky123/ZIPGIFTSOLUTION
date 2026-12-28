import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppTextInput as TextInput } from '../components/AppTextInput';
import { mobileApiFetch, mobileFetchBlob, resolveMediaUrl } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';

type Props = NativeStackScreenProps<RootStackParamList, 'StaffBarcodeScan'>;

interface LookupResult {
  barcode: string;
  variant: {
    id: string;
    sku: string;
    variantName: string;
    sellingPrice: string | number;
    discountPrice?: string | number | null;
    mrp: string | number;
    purchasePrice?: string | number;
    inventoryBalances?: Array<{ availableQty: string | number }>;
    product: {
      name: string;
      images?: Array<{ url: string }>;
      category?: { name: string };
    };
  };
}

function canViewMobilePurchaseCost(
  permissions: readonly string[] = [],
  roles: ReadonlyArray<{ roleCode: string }> = [],
): boolean {
  if (roles.some((r) => r.roleCode === 'SUPER_ADMIN' || r.roleCode === 'OWNER')) return true;
  return (
    permissions.includes('purchases:read') ||
    permissions.includes('finance:view_profit') ||
    permissions.includes('catalog:write')
  );
}

export function StaffBarcodeScanScreen({ navigation }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const allowCost = canViewMobilePurchaseCost(user?.permissions ?? [], user?.roles ?? []);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<LookupResult | null>(null);
  const [receiveQty, setReceiveQty] = useState('10');
  const [printCopies, setPrintCopies] = useState('1');
  const [printPreset, setPrintPreset] = useState<'A4_3X8' | 'THERMAL_50X25'>('A4_3X8');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const videoElemRef = useRef<unknown>(null);

  async function runLookup(rawCode: string) {
    const clean = rawCode.trim();
    if (!clean) return;
    setSearching(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await mobileApiFetch<LookupResult>(
        `/catalog/barcodes/lookup/${encodeURIComponent(clean)}`,
      );
      if (!res.success || !res.data) {
        setFound(null);
        setErrorMsg(res.error?.message ?? `No product matched "${clean}"`);
        return;
      }
      setFound(res.data);
      const qty = (res.data.variant.inventoryBalances ?? []).reduce(
        (s, b) => s + Number(b.availableQty),
        0,
      );
      setPrintCopies(String(Math.max(1, Math.min(500, Math.round(qty || 1)))));
    } finally {
      setSearching(false);
    }
  }

  useEffect(() => {
    if (!cameraOpen || Platform.OS !== 'web') return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    async function bootWebCamera() {
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      const Detector = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: unknown) => Promise<Array<{ rawValue?: string }>>;
        };
      }).BarcodeDetector;
      if (!nav?.mediaDevices?.getUserMedia || !Detector) {
        setErrorMsg(
          'Live camera barcode detection is unavailable in this browser. Type SKU or use a USB/Bluetooth scanner.',
        );
        setCameraOpen(false);
        return;
      }
      try {
        stream = await nav.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const el = videoElemRef.current as HTMLVideoElement | null;
        if (el && !cancelled) {
          el.srcObject = stream;
          await el.play();
          const detector = new Detector({
            formats: ['code_128', 'ean_13', 'ean_8', 'upc_a', 'qr_code'],
          });
          timer = setInterval(() => {
            if (!el || el.readyState < 2) return;
            detector
              .detect(el)
              .then((hits) => {
                const code = hits[0]?.rawValue?.trim();
                if (code && !cancelled) {
                  setCameraOpen(false);
                  setQuery(code);
                  void runLookup(code);
                }
              })
              .catch(() => undefined);
          }, 450);
        }
      } catch {
        setErrorMsg('Camera access denied. Use USB scanner or search by SKU.');
        setCameraOpen(false);
      }
    }

    void bootWebCamera();
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOpen]);

  if (!user || user.userType !== 'STAFF') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerBox}>
          <Text style={styles.title}>Staff Access Required</Text>
          <TouchableOpacity onPress={() => navigation.replace('Auth')} style={styles.navyBtn}>
            <Text style={styles.navyBtnText}>Sign In as Staff</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  async function handleReceiveStock() {
    if (!found) return;
    const qty = Math.floor(Number(receiveQty));
    if (Number.isNaN(qty) || qty <= 0) {
      setErrorMsg('Enter received quantity > 0.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await mobileApiFetch<{ availableQty: number }>('/inventory/receive', {
        method: 'POST',
        body: JSON.stringify({
          variantId: found.variant.id,
          quantity: qty,
          idempotencyKey: `mscan-${found.variant.id}-${Date.now().toString(36)}`,
          notes: `Received via mobile scanner (${found.variant.sku})`,
        }),
      });
      if (!res.success || !res.data) {
        setErrorMsg(res.error?.message ?? 'Failed to receive stock');
        return;
      }
      setStatusMsg(`Added +${qty} pcs! Updated stock: ${res.data.availableQty}`);
      await runLookup(found.variant.sku);
    } finally {
      setBusy(false);
    }
  }

  async function handleReprint() {
    if (!found) return;
    const copies = Math.max(1, Math.min(500, Math.floor(Number(printCopies) || 1)));
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await mobileFetchBlob('/catalog/labels/pdf', {
        method: 'POST',
        body: JSON.stringify({
          items: [{ variantId: found.variant.id, copies }],
          preset: printPreset,
          showPrice: true,
          priceType: 'SELLING',
          showCutLines: true,
        }),
      });
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(URL.createObjectURL(res.blob), '_blank', 'noopener,noreferrer');
      } else {
        Alert.alert(
          'Labels Generated',
          `Generated ${copies} barcode label(s) for ${found.variant.sku} without changing stock.`,
        );
      }
      setStatusMsg(`Reprinted ${copies} barcode label(s) — inventory unchanged.`);
    } finally {
      setBusy(false);
    }
  }

  const availQty = found
    ? (found.variant.inventoryBalances ?? []).reduce((s, b) => s + Number(b.availableQty), 0)
    : 0;
  const sellPrice = found
    ? Number(found.variant.discountPrice ?? found.variant.sellingPrice)
    : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>SCAN BARCODE OR SEARCH SKU</Text>
          <View style={styles.searchRow}>
            <TextInput
              placeholder="Scan barcode or enter SKU (e.g. GS-000001)"
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => void runLookup(query)}
              autoCapitalize="characters"
              style={[styles.input, { flex: 1 }]}
            />
            {Platform.OS === 'web' ? (
              <TouchableOpacity onPress={() => setCameraOpen((v) => !v)} style={styles.camBtn}>
                <Ionicons name="camera" size={18} color={COLORS.gold400} />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            disabled={searching}
            onPress={() => void runLookup(query)}
            style={styles.goldBtn}
          >
            {searching ? (
              <ActivityIndicator color={COLORS.navy950} />
            ) : (
              <Text style={styles.goldBtnText}>Scan / Search SKU</Text>
            )}
          </TouchableOpacity>

          {cameraOpen && Platform.OS === 'web' ? (
            <View style={{ height: 200, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' }}>
              <video
                ref={(el) => {
                  videoElemRef.current = el;
                }}
                muted
                playsInline
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </View>
          ) : null}
        </View>

        {errorMsg ? <Text style={styles.errorBanner}>{errorMsg}</Text> : null}
        {statusMsg ? <Text style={styles.successBanner}>{statusMsg}</Text> : null}

        {found ? (
          <View style={styles.card}>
            <View style={styles.productHead}>
              <View style={styles.thumbBox}>
                {found.variant.product.images?.[0]?.url ? (
                  <Image
                    source={{ uri: resolveMediaUrl(found.variant.product.images[0].url)! }}
                    style={styles.thumbImg}
                    resizeMode="cover"
                  />
                ) : (
                  <Ionicons name="gift" size={24} color={COLORS.gold500} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.prodTitle}>{found.variant.product.name}</Text>
                <Text style={styles.prodMeta}>
                  SKU: {found.variant.sku} · Barcode: {found.barcode}
                </Text>
                <Text style={styles.priceLine}>
                  Selling: ₹{sellPrice} · Available Stock: {availQty}
                </Text>
                {allowCost && found.variant.purchasePrice !== undefined ? (
                  <Text style={styles.costMeta}>
                    Purchase Cost: ₹{found.variant.purchasePrice}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.divider} />
            <Text style={styles.sectionLabel}>RECEIVE STOCK (IDEMPOTENT)</Text>
            <View style={styles.searchRow}>
              <TextInput
                keyboardType="numeric"
                value={receiveQty}
                onChangeText={setReceiveQty}
                style={[styles.input, { flex: 1 }]}
              />
              <TouchableOpacity
                disabled={busy}
                onPress={() => void handleReceiveStock()}
                style={styles.navyBtn}
              >
                <Text style={styles.navyBtnText}>+ Receive Stock</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.divider} />
            <Text style={styles.sectionLabel}>REPRINT BARCODE LABELS (NO STOCK CHANGE)</Text>
            <View style={styles.searchRow}>
              <TextInput
                keyboardType="numeric"
                value={printCopies}
                onChangeText={setPrintCopies}
                placeholder="Count (e.g. 100)"
                style={[styles.input, { flex: 1 }]}
              />
              <TouchableOpacity
                onPress={() =>
                  setPrintPreset((p) => (p === 'A4_3X8' ? 'THERMAL_50X25' : 'A4_3X8'))
                }
                style={styles.outlineBtn}
              >
                <Text style={styles.outlineBtnText}>
                  {printPreset === 'A4_3X8' ? 'Epson A4 (3×8)' : '50×25mm'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={busy}
                onPress={() => void handleReprint()}
                style={styles.goldBtnSmall}
              >
                <Text style={styles.goldBtnText}>Reprint</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  scroll: { padding: 14, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.navy900 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  sectionLabel: { fontSize: 11, fontWeight: '800', color: COLORS.navy900, letterSpacing: 0.7 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderColor: COLORS.navy100,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.navy950,
  },
  camBtn: { backgroundColor: COLORS.navy900, padding: 10, borderRadius: 10 },
  goldBtn: { backgroundColor: COLORS.gold500, borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  goldBtnSmall: { backgroundColor: COLORS.gold500, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  goldBtnText: { color: COLORS.navy950, fontWeight: '900', fontSize: 13 },
  navyBtn: { backgroundColor: COLORS.navy900, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  navyBtnText: { color: COLORS.gold400, fontWeight: '800', fontSize: 12 },
  outlineBtn: { borderRadius: 10, borderWidth: 1, borderColor: COLORS.navy900, paddingHorizontal: 10, paddingVertical: 10 },
  outlineBtnText: { color: COLORS.navy900, fontWeight: '700', fontSize: 11 },
  errorBanner: { backgroundColor: '#FFE4E6', color: '#9F1239', padding: 10, borderRadius: 10, fontSize: 12, fontWeight: '600' },
  successBanner: { backgroundColor: '#D1FAE5', color: '#065F46', padding: 10, borderRadius: 10, fontSize: 12, fontWeight: '700' },
  productHead: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumbBox: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: COLORS.navy900,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: { width: '100%', height: '100%' },
  prodTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  prodMeta: { fontSize: 11, color: COLORS.slate500, marginTop: 2 },
  priceLine: { fontSize: 13, fontWeight: '800', color: '#047857', marginTop: 4 },
  costMeta: { fontSize: 11, color: COLORS.navy900, fontWeight: '600', marginTop: 2 },
  divider: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 4 },
});
