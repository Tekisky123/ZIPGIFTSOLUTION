import { useEffect, useRef, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppTextInput as TextInput } from '../components/AppTextInput';
import { mobileApiFetch, mobileFetchBlob, resolveMediaUrl } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';

type Props = NativeStackScreenProps<RootStackParamList, 'StaffQuickAdd'>;

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
}

interface GstSlabOption {
  id: string;
  name: string;
  ratePercent: string;
}

interface VariantDraft {
  color: string;
  size: string;
  design: string;
  quantity: string;
  purchasePrice: string;
  sellingPrice: string;
  mrp: string;
}

interface DuplicateMatch {
  productId: string;
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  barcode: string;
  sellingPrice: number;
  mrp: number;
  availableQty: number;
  exactVariantMatch: boolean;
}

interface PrintedVariantRef {
  variantId: string;
  productName: string;
  sku: string;
  sellingPrice: number;
  mrp: number;
  stockQty: number;
}

function createDraft(): VariantDraft {
  return {
    color: '',
    size: '',
    design: '',
    quantity: '1',
    purchasePrice: '',
    sellingPrice: '',
    mrp: '',
  };
}

function makeKey(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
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

export function StaffQuickAddScreen({ navigation }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const allowCost = canViewMobilePurchaseCost(user?.permissions ?? [], user?.roles ?? []);

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [gstSlabs, setGstSlabs] = useState<GstSlabOption[]>([]);
  const [mainCategoryId, setMainCategoryId] = useState('');
  const [subCategoryId, setSubCategoryId] = useState('');
  const [gstSlabId, setGstSlabId] = useState('');
  const [pickerModal, setPickerModal] = useState<'main' | 'sub' | null>(null);

  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [suggestNote, setSuggestNote] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>([createDraft()]);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeKey('mqa'));

  // Print / Reprint modal state
  const [lastCreated, setLastCreated] = useState<PrintedVariantRef[]>([]);
  const [printOpen, setPrintOpen] = useState(false);
  const [printPreset, setPrintPreset] = useState<'A4_3X8' | 'A4_4X10' | 'A4_5X13' | 'THERMAL_50X25' | 'THERMAL_38X25'>('A4_3X8');
  const [printCopies, setPrintCopies] = useState('1');
  const [printShowPrice, setPrintShowPrice] = useState(true);
  const [printingPdf, setPrintingPdf] = useState(false);

  const nameRef = useRef<{ focus?: () => void } | null>(null);

  useEffect(() => {
    void (async () => {
      const [catRes, slabRes] = await Promise.all([
        mobileApiFetch<CategoryOption[]>('/catalog/categories'),
        mobileApiFetch<GstSlabOption[]>('/catalog/gst-slabs'),
      ]);
      if (catRes.success && catRes.data) {
        setCategories(catRes.data);
        const mains = catRes.data.filter((c) => !c.parentId && c.slug !== 'test');
        if (mains[0]) {
          setMainCategoryId(mains[0].id);
          const sub = catRes.data.find((c) => c.parentId === mains[0]!.id);
          if (sub) setSubCategoryId(sub.id);
        }
      }
      if (slabRes.success && slabRes.data?.[0]) {
        setGstSlabs(slabRes.data);
        setGstSlabId(slabRes.data[0].id);
      }
    })();
  }, []);

  useEffect(() => {
    const clean = name.trim();
    if (clean.length < 2) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ name: clean });
      if (variants[0]?.color.trim()) params.set('color', variants[0].color.trim());
      if (variants[0]?.size.trim()) params.set('size', variants[0].size.trim());
      mobileApiFetch<DuplicateMatch[]>(`/catalog/quick-duplicates?${params.toString()}`).then((res) => {
        if (res.success && res.data) setDuplicates(res.data);
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [name, variants]);

  if (!user || user.userType !== 'STAFF') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.blockedBox}>
          <Ionicons name="lock-closed-outline" size={34} color={COLORS.navy900} />
          <Text style={styles.blockedTitle}>Staff Access Required</Text>
          <Text style={styles.blockedSub}>
            Sign in with Staff Login to capture products, assign GS-SKUs, and print barcode labels.
          </Text>
          <TouchableOpacity onPress={() => navigation.replace('Auth')} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Open Staff Sign In</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const mainCats = categories.filter((c) => !c.parentId && c.slug !== 'test');
  const subCats = categories.filter((c) => c.parentId === mainCategoryId);
  const selectedMain = mainCats.find((c) => c.id === mainCategoryId);
  const selectedSub = subCats.find((c) => c.id === subCategoryId);

  async function pickPhoto(useCamera: boolean) {
    setErrorMsg(null);
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErrorMsg(`Permission needed to access ${useCamera ? 'camera' : 'photos'}.`);
        return;
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({ base64: true, quality: 0.72 })
        : await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.72 });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) {
        setErrorMsg('Could not read selected image data.');
        return;
      }

      const mime = asset.mimeType || 'image/jpeg';
      const dataUrl = `data:${mime};base64,${asset.base64}`;
      const fileName = asset.fileName || undefined;

      setUploading(true);
      const [upRes, sugRes] = await Promise.all([
        mobileApiFetch<{ url: string }>('/catalog/media/upload', {
          method: 'POST',
          body: JSON.stringify({ dataUrl, folder: 'products' }),
        }),
        mobileApiFetch<{
          suggestedName: string | null;
          suggestedMainCategoryId: string | null;
          suggestedSubCategoryId: string | null;
          visibleAttributes: { color: string | null; size: string | null };
          note: string;
        }>('/catalog/quick-suggest', {
          method: 'POST',
          body: JSON.stringify({ fileName, dataUrl }),
        }),
      ]);

      if (!upRes.success || !upRes.data) {
        setErrorMsg(upRes.error?.message ?? 'Image upload failed');
      } else {
        setImageUrl(upRes.data.url);
      }

      if (sugRes.success && sugRes.data) {
        const s = sugRes.data;
        if (s.suggestedName && !name.trim()) setName(s.suggestedName);
        if (s.suggestedMainCategoryId) {
          setMainCategoryId(s.suggestedMainCategoryId);
          setSubCategoryId(s.suggestedSubCategoryId ?? '');
        }
        if (s.visibleAttributes.color || s.visibleAttributes.size) {
          setVariants((prev) =>
            prev.map((v, i) =>
              i === 0
                ? {
                    ...v,
                    color: v.color || s.visibleAttributes.color || '',
                    size: v.size || s.visibleAttributes.size || '',
                  }
                : v,
            ),
          );
        }
        setSuggestNote(s.note);
      }
    } catch {
      setErrorMsg('Unable to capture or upload image.');
    } finally {
      setUploading(false);
    }
  }

  async function addStockToExisting(dup: DuplicateMatch) {
    const qty = Math.max(1, Math.floor(Number(variants[0]?.quantity || '1')));
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await mobileApiFetch<{ availableQty: number }>('/inventory/receive', {
        method: 'POST',
        body: JSON.stringify({
          variantId: dup.variantId,
          quantity: qty,
          ...(allowCost && variants[0]?.purchasePrice
            ? { unitCost: Number(variants[0].purchasePrice) }
            : {}),
          idempotencyKey: makeKey('mrcv'),
          notes: `Mobile Quick Add stock receive (${dup.sku})`,
        }),
      });
      if (!res.success || !res.data) {
        setErrorMsg(res.error?.message ?? 'Failed to add stock');
        return;
      }
      setLastCreated([
        {
          variantId: dup.variantId,
          productName: dup.productName,
          sku: dup.sku,
          sellingPrice: dup.sellingPrice,
          mrp: dup.mrp,
          stockQty: qty,
        },
      ]);
      setPrintCopies(String(qty));
      setSuccessMsg(`Added +${qty} pcs to ${dup.sku}. Available: ${res.data.availableQty}.`);
      setDuplicates([]);
    } finally {
      setSaving(false);
    }
  }

  async function saveProduct(mode: 'save' | 'print' | 'next', allowDuplicate = false) {
    setErrorMsg(null);
    setSuccessMsg(null);
    const catId = subCategoryId || mainCategoryId;
    if (!name.trim() || !catId) {
      setErrorMsg('Enter product name and choose a category.');
      return;
    }

    const prepared = variants.map((v) => ({
      color: v.color.trim() || undefined,
      size: v.size.trim() || undefined,
      design: v.design.trim() || undefined,
      quantity: Math.max(0, Math.floor(Number(v.quantity || 0))),
      purchasePrice: allowCost ? Math.max(0, Number(v.purchasePrice || 0)) : 0,
      sellingPrice: Number(v.sellingPrice),
      mrp: v.mrp.trim() ? Number(v.mrp) : undefined,
    }));

    if (prepared.some((v) => !v.sellingPrice || v.sellingPrice <= 0)) {
      setErrorMsg('Enter a valid selling price (> ₹0).');
      return;
    }

    setSaving(true);
    try {
      const res = await mobileApiFetch<{
        product: {
          name: string;
          variants: Array<{
            id: string;
            sku: string;
            sellingPrice: string;
            mrp: string;
          }>;
        };
      }>('/catalog/quick-add', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          categoryId: catId,
          ...(gstSlabId ? { gstSlabId } : {}),
          ...(imageUrl ? { imageUrl } : {}),
          allowDuplicate,
          idempotencyKey,
          variants: prepared,
        }),
      });

      if (!res.success || !res.data) {
        setErrorMsg(res.error?.message ?? 'Could not save product');
        return;
      }

      const created = res.data.product;
      const items: PrintedVariantRef[] = created.variants.map((v, i) => ({
        variantId: v.id,
        productName: created.name,
        sku: v.sku,
        sellingPrice: Number(v.sellingPrice),
        mrp: Number(v.mrp),
        stockQty: prepared[i]?.quantity ?? 1,
      }));
      setLastCreated(items);
      setPrintCopies(String(Math.max(1, items[0]?.stockQty || 1)));
      setSuccessMsg(`Saved ${created.name} · SKU: ${items.map((i) => i.sku).join(', ')}`);

      if (mode === 'print') {
        setPrintOpen(true);
      }

      setName('');
      setImageUrl('');
      setSuggestNote(null);
      setDuplicates([]);
      setHasVariants(false);
      setVariants([createDraft()]);
      setIdempotencyKey(makeKey('mqa'));

      if (mode === 'next') {
        setTimeout(() => nameRef.current?.focus?.(), 60);
      }
    } finally {
      setSaving(false);
    }
  }

  async function downloadOrPrintPdf() {
    if (lastCreated.length === 0) return;
    setPrintingPdf(true);
    setErrorMsg(null);
    try {
      const count = Math.max(1, Math.min(500, Math.floor(Number(printCopies) || 1)));
      const res = await mobileFetchBlob('/catalog/labels/pdf', {
        method: 'POST',
        body: JSON.stringify({
          items: lastCreated.map((v) => ({ variantId: v.variantId, copies: count })),
          preset: printPreset,
          showPrice: printShowPrice,
          priceType: 'SELLING',
          showCutLines: true,
        }),
      });
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const blobUrl = URL.createObjectURL(res.blob);
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      } else {
        Alert.alert(
          'Barcode PDF Ready',
          `Generated ${count} Code 128 barcode label(s) (${printPreset}). Print from Admin Web Catalog or Epson M200 desktop print dialog.`,
        );
      }
      setPrintOpen(false);
    } finally {
      setPrintingPdf(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.topActionsRow}>
          <TouchableOpacity
            onPress={() => navigation.navigate('StaffBarcodeScan')}
            style={styles.topOutlineBtn}
          >
            <Ionicons name="barcode-outline" size={16} color={COLORS.navy900} />
            <Text style={styles.topOutlineText}>Scan / Search SKU</Text>
          </TouchableOpacity>
          {lastCreated.length > 0 ? (
            <TouchableOpacity onPress={() => setPrintOpen(true)} style={styles.topGoldBtn}>
              <Ionicons name="print-outline" size={16} color={COLORS.navy950} />
              <Text style={styles.topGoldText}>Reprint ({lastCreated[0]!.sku})</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {errorMsg ? <Text style={styles.errorBanner}>{errorMsg}</Text> : null}
        {successMsg ? <Text style={styles.successBanner}>{successMsg}</Text> : null}

        {/* Photo Capture Card */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>1. PRODUCT PHOTO</Text>
          <View style={styles.photoPreviewBox}>
            {imageUrl ? (
              <Image
                source={{ uri: resolveMediaUrl(imageUrl) ?? imageUrl }}
                style={styles.photoImg}
                resizeMode="contain"
              />
            ) : (
              <Text style={styles.photoPlaceholder}>
                Capture with camera or upload a photo
              </Text>
            )}
          </View>
          <View style={styles.row2}>
            <TouchableOpacity
              onPress={() => void pickPhoto(true)}
              disabled={uploading}
              style={styles.navyBtnHalf}
            >
              <Ionicons name="camera-outline" size={16} color={COLORS.gold400} />
              <Text style={styles.navyBtnText}>{uploading ? 'Wait...' : 'Camera'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void pickPhoto(false)}
              disabled={uploading}
              style={styles.outlineBtnHalf}
            >
              <Ionicons name="image-outline" size={16} color={COLORS.navy900} />
              <Text style={styles.outlineBtnText}>Upload Photo</Text>
            </TouchableOpacity>
          </View>
          {suggestNote ? <Text style={styles.noteText}>{suggestNote}</Text> : null}
        </View>

        {/* Product Details & Category */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>2. PRODUCT DETAILS &amp; CATEGORY</Text>
          <TextInput
            ref={(el) => {
              nameRef.current = el as unknown as { focus?: () => void } | null;
            }}
            placeholder="Product Name (e.g. Wooden Photo Frame 5×7)"
            value={name}
            onChangeText={setName}
            style={styles.input}
          />
          <View style={styles.row2}>
            <TouchableOpacity onPress={() => setPickerModal('main')} style={styles.pickerBtn}>
              <Text style={styles.pickerLabel}>Main Category</Text>
              <Text style={styles.pickerVal} numberOfLines={1}>
                {selectedMain?.name ?? 'Select Category'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setPickerModal('sub')} style={styles.pickerBtn}>
              <Text style={styles.pickerLabel}>Subcategory</Text>
              <Text style={styles.pickerVal} numberOfLines={1}>
                {selectedSub?.name ?? 'Direct'}
              </Text>
            </TouchableOpacity>
          </View>

          {duplicates.length > 0 ? (
            <View style={styles.dupBox}>
              <View style={styles.dupHeader}>
                <Text style={styles.dupTitle}>Possible Duplicate — Add Stock?</Text>
                <TouchableOpacity onPress={() => void saveProduct('save', true)}>
                  <Text style={styles.dupOverride}>Create New Anyway</Text>
                </TouchableOpacity>
              </View>
              {duplicates.slice(0, 2).map((d) => (
                <View key={d.variantId} style={styles.dupRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dupItemName}>{d.productName}</Text>
                    <Text style={styles.dupItemMeta}>
                      {d.sku} · Stock {d.availableQty} · ₹{d.sellingPrice}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => void addStockToExisting(d)}
                    style={styles.dupAddBtn}
                  >
                    <Text style={styles.dupAddText}>+ Add Stock</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* Stock, Prices & Variants */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionLabel}>3. STOCK, PRICE &amp; VARIANTS</Text>
            <TouchableOpacity
              onPress={() => {
                const next = !hasVariants;
                setHasVariants(next);
                if (!next) setVariants((p) => [p[0] ?? createDraft()]);
              }}
            >
              <Text style={styles.variantToggle}>
                {hasVariants ? 'Single Item Mode' : '+ Multiple Sizes/Colours'}
              </Text>
            </TouchableOpacity>
          </View>

          {variants.map((v, idx) => (
            <View key={idx} style={styles.variantBox}>
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldHint}>Qty *</Text>
                  <TextInput
                    keyboardType="numeric"
                    placeholder="100"
                    value={v.quantity}
                    onChangeText={(txt) =>
                      setVariants((p) => p.map((r, i) => (i === idx ? { ...r, quantity: txt } : r)))
                    }
                    style={styles.input}
                  />
                </View>
                {allowCost ? (
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldHint}>Purchase ₹</Text>
                    <TextInput
                      keyboardType="numeric"
                      placeholder="80"
                      value={v.purchasePrice}
                      onChangeText={(txt) =>
                        setVariants((p) =>
                          p.map((r, i) => (i === idx ? { ...r, purchasePrice: txt } : r)),
                        )
                      }
                      style={styles.input}
                    />
                  </View>
                ) : null}
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldHint}>Selling ₹ *</Text>
                  <TextInput
                    keyboardType="numeric"
                    placeholder="199"
                    value={v.sellingPrice}
                    onChangeText={(txt) =>
                      setVariants((p) =>
                        p.map((r, i) => (i === idx ? { ...r, sellingPrice: txt } : r)),
                      )
                    }
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.row2}>
                <TextInput
                  placeholder="MRP ₹ (opt)"
                  keyboardType="numeric"
                  value={v.mrp}
                  onChangeText={(txt) =>
                    setVariants((p) => p.map((r, i) => (i === idx ? { ...r, mrp: txt } : r)))
                  }
                  style={[styles.input, { flex: 1 }]}
                />
                <TextInput
                  placeholder="Size (5×7)"
                  value={v.size}
                  onChangeText={(txt) =>
                    setVariants((p) => p.map((r, i) => (i === idx ? { ...r, size: txt } : r)))
                  }
                  style={[styles.input, { flex: 1 }]}
                />
                <TextInput
                  placeholder="Colour"
                  value={v.color}
                  onChangeText={(txt) =>
                    setVariants((p) => p.map((r, i) => (i === idx ? { ...r, color: txt } : r)))
                  }
                  style={[styles.input, { flex: 1 }]}
                />
              </View>
            </View>
          ))}

          {hasVariants ? (
            <TouchableOpacity
              onPress={() => setVariants((p) => [...p, createDraft()])}
              style={styles.addVarBtn}
            >
              <Text style={styles.addVarText}>+ Add Another Size / Colour Variant</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionStack}>
          <TouchableOpacity
            disabled={saving}
            onPress={() => void saveProduct('print')}
            style={styles.goldPrimaryBtn}
          >
            {saving ? (
              <ActivityIndicator color={COLORS.navy950} />
            ) : (
              <Text style={styles.goldPrimaryText}>Save &amp; Print Barcodes</Text>
            )}
          </TouchableOpacity>
          <View style={styles.row2}>
            <TouchableOpacity
              disabled={saving}
              onPress={() => void saveProduct('next')}
              style={[styles.navyBtnHalf, { flex: 1 }]}
            >
              <Text style={styles.navyBtnText}>Save &amp; Add Next →</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={saving}
              onPress={() => void saveProduct('save')}
              style={[styles.outlineBtnHalf, { flex: 1 }]}
            >
              <Text style={styles.outlineBtnText}>Add Product</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Category Picker Modal */}
      <Modal visible={pickerModal !== null} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              {pickerModal === 'main' ? 'Select Main Category' : 'Select Subcategory'}
            </Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {pickerModal === 'main'
                ? mainCats.map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => {
                        setMainCategoryId(c.id);
                        const sub = categories.find((s) => s.parentId === c.id);
                        setSubCategoryId(sub?.id ?? '');
                        setPickerModal(null);
                      }}
                      style={styles.modalRow}
                    >
                      <Text style={styles.modalRowText}>{c.name}</Text>
                    </TouchableOpacity>
                  ))
                : [
                    <TouchableOpacity
                      key="none"
                      onPress={() => {
                        setSubCategoryId('');
                        setPickerModal(null);
                      }}
                      style={styles.modalRow}
                    >
                      <Text style={styles.modalRowText}>Direct in Main Category</Text>
                    </TouchableOpacity>,
                    ...subCats.map((s) => (
                      <TouchableOpacity
                        key={s.id}
                        onPress={() => {
                          setSubCategoryId(s.id);
                          setPickerModal(null);
                        }}
                        style={styles.modalRow}
                      >
                        <Text style={styles.modalRowText}>{s.name}</Text>
                      </TouchableOpacity>
                    )),
                  ]}
            </ScrollView>
            <TouchableOpacity onPress={() => setPickerModal(null)} style={styles.modalClose}>
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Print / Reprint Options Modal */}
      <Modal visible={printOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Print Code 128 Barcode Labels</Text>
            <Text style={styles.fieldHint}>Copies per variant (e.g. 1, 100, custom)</Text>
            <TextInput
              keyboardType="numeric"
              value={printCopies}
              onChangeText={setPrintCopies}
              style={styles.input}
            />
            <View style={styles.chipRow}>
              {[
                { key: 'A4_3X8' as const, label: 'Epson M200 A4 (3×8)' },
                { key: 'A4_4X10' as const, label: 'A4 (4×10)' },
                { key: 'A4_5X13' as const, label: 'A4 (5×13)' },
                { key: 'THERMAL_50X25' as const, label: '50×25mm' },
                { key: 'THERMAL_38X25' as const, label: '38×25mm' },
              ].map((p) => (
                <TouchableOpacity
                  key={p.key}
                  onPress={() => setPrintPreset(p.key)}
                  style={[styles.presetChip, printPreset === p.key && styles.presetChipActive]}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      printPreset === p.key && styles.presetChipTextActive,
                    ]}
                  >
                    {p.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              onPress={() => setPrintShowPrice((v) => !v)}
              style={styles.togglePriceRow}
            >
              <Ionicons
                name={printShowPrice ? 'checkbox' : 'square-outline'}
                size={18}
                color={COLORS.navy900}
              />
              <Text style={styles.modalRowText}>Show Selling Price on Barcode Label</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={printingPdf}
              onPress={() => void downloadOrPrintPdf()}
              style={styles.goldPrimaryBtn}
            >
              <Text style={styles.goldPrimaryText}>
                {printingPdf ? 'Generating PDF...' : 'Generate Barcode PDF'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setPrintOpen(false)} style={styles.modalClose}>
              <Text style={styles.modalCloseText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  scroll: { padding: 14, gap: 12, paddingBottom: 32, maxWidth: 640, width: '100%', alignSelf: 'center' },
  topActionsRow: { flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  topOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.navy900,
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  topOutlineText: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  topGoldBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    backgroundColor: COLORS.gold400,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  topGoldText: { fontSize: 12, fontWeight: '800', color: COLORS.navy950 },
  errorBanner: { backgroundColor: '#FFE4E6', color: '#9F1239', padding: 10, borderRadius: 10, fontSize: 12, fontWeight: '600' },
  successBanner: { backgroundColor: '#D1FAE5', color: '#065F46', padding: 10, borderRadius: 10, fontSize: 12, fontWeight: '700' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  sectionLabel: { fontSize: 11, fontWeight: '800', color: COLORS.navy900, letterSpacing: 0.7 },
  photoPreviewBox: {
    height: 150,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.navy100,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoImg: { width: '100%', height: '100%' },
  photoPlaceholder: { fontSize: 12, color: COLORS.slate500, textAlign: 'center', paddingHorizontal: 16 },
  row2: { flexDirection: 'row', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navyBtnHalf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 11,
  },
  navyBtnText: { color: COLORS.gold400, fontWeight: '800', fontSize: 12 },
  outlineBtnHalf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 11,
  },
  outlineBtnText: { color: COLORS.navy900, fontWeight: '800', fontSize: 12 },
  noteText: { fontSize: 11, color: COLORS.navy900, backgroundColor: '#FEF9C3', padding: 8, borderRadius: 8 },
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
  pickerBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    borderRadius: 10,
    padding: 9,
    backgroundColor: '#F8FAFC',
  },
  pickerLabel: { fontSize: 10, fontWeight: '700', color: COLORS.slate500 },
  pickerVal: { fontSize: 12, fontWeight: '700', color: COLORS.navy900, marginTop: 2 },
  dupBox: { backgroundColor: '#FFFBEB', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#FCD34D', gap: 8 },
  dupHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dupTitle: { fontSize: 11, fontWeight: '800', color: '#92400E' },
  dupOverride: { fontSize: 11, fontWeight: '700', color: COLORS.navy900, textDecorationLine: 'underline' },
  dupRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.white, padding: 8, borderRadius: 8 },
  dupItemName: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  dupItemMeta: { fontSize: 11, color: COLORS.slate500 },
  dupAddBtn: { backgroundColor: COLORS.navy900, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  dupAddText: { color: COLORS.gold400, fontSize: 11, fontWeight: '800' },
  variantToggle: { fontSize: 11, fontWeight: '800', color: COLORS.gold700 },
  variantBox: { gap: 8, padding: 10, borderRadius: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.navy100 },
  fieldHint: { fontSize: 10, fontWeight: '700', color: COLORS.slate500, marginBottom: 3 },
  addVarBtn: { alignItems: 'center', paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: COLORS.navy900 },
  addVarText: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  actionStack: { gap: 10 },
  goldPrimaryBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  goldPrimaryText: { color: COLORS.navy950, fontSize: 14, fontWeight: '900' },
  blockedBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 10 },
  blockedTitle: { fontSize: 18, fontWeight: '800', color: COLORS.navy900 },
  blockedSub: { fontSize: 13, color: COLORS.slate500, textAlign: 'center' },
  primaryBtn: { backgroundColor: COLORS.navy900, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  primaryBtnText: { color: COLORS.gold400, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(4,12,28,0.65)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, gap: 10 },
  modalTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  modalRow: { paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  modalRowText: { fontSize: 13, fontWeight: '600', color: COLORS.navy900 },
  modalClose: { paddingVertical: 10, alignItems: 'center' },
  modalCloseText: { fontSize: 13, fontWeight: '700', color: COLORS.slate500 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: { borderRadius: 999, borderWidth: 1, borderColor: COLORS.navy100, paddingHorizontal: 10, paddingVertical: 6 },
  presetChipActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  presetChipText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  presetChipTextActive: { color: COLORS.gold400 },
  togglePriceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
});
