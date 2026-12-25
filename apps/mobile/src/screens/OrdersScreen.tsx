import {
  type ComponentRef,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Image,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatApiError, mobileApiFetch, resolveMediaUrl } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';

type Props = NativeStackScreenProps<RootStackParamList, 'Orders'>;
type OrderFilterTab = 'all' | 'active' | 'completed';

const ORDERS_PAGE_SIZE = 10;
const USE_NATIVE = Platform.OS !== 'web';
const COMPLETED_STATUSES = new Set(['DELIVERED', 'CANCELLED', 'RETURNED']);

function getStatusTone(status: string) {
  if (status === 'DELIVERED') {
    return { bg: COLORS.emerald50, border: 'rgba(4, 120, 87, 0.28)', text: COLORS.emerald700 };
  }
  if (status === 'CANCELLED' || status === 'RETURNED') {
    return { bg: COLORS.rose50, border: 'rgba(190, 18, 60, 0.28)', text: COLORS.rose700 };
  }
  return { bg: COLORS.gold100, border: 'rgba(234, 179, 8, 0.55)', text: COLORS.navy900 };
}

interface OrderRow {
  id: string;
  orderNumber: string;
  status: string;
  paymentMode?: string;
  paymentStatus?: string;
  grandTotal: string;
  couponCode?: string | null;
  discountTotal?: string | null;
  invoice?: { invoiceNumber: string } | null;
  createdAt: string;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    quantity: string | number;
    variant?: {
      product?: {
        slug?: string;
        images?: Array<{ url: string }>;
      } | null;
    } | null;
  }>;
}

function appendUniqueOrders(prev: OrderRow[], incoming: OrderRow[]): OrderRow[] {
  if (incoming.length === 0) return prev;
  const seen = new Set(prev.map((o) => o.id));
  const next = incoming.filter((o) => !seen.has(o.id));
  return next.length > 0 ? [...prev, ...next] : prev;
}

function OrdersSkeletonList({ isWide }: { isWide: boolean }) {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.9,
          duration: 750,
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View
      style={[styles.skeletonStack, isWide && styles.skeletonGrid]}
      accessibilityLabel="Loading orders"
    >
      {[0, 1, 2, 3].map((idx) => (
        <Animated.View
          key={idx}
          style={[styles.card, isWide && styles.cardGridItem, { opacity: pulse }]}
        >
          <View style={styles.cardRow}>
            <View style={[styles.thumbWrap, styles.skelBlock]} />
            <View style={styles.cardBody}>
              <View style={styles.row}>
                <View style={[styles.skelLine, { width: 112, height: 14 }]} />
                <View style={[styles.skelLine, { width: 84, height: 18, borderRadius: 999 }]} />
              </View>
              <View style={[styles.skelLine, { width: '78%', height: 12 }]} />
              <View style={[styles.skelLine, { width: '54%', height: 14 }]} />
              <View style={styles.cardFooterRow}>
                <View style={[styles.skelLine, { width: 88, height: 11 }]} />
                <View style={[styles.skelLine, { width: 92, height: 24, borderRadius: 999 }]} />
              </View>
            </View>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

const OrderCard = memo(function OrderCard({
  item,
  isWide,
  onPressOrder,
}: {
  item: OrderRow;
  isWide: boolean;
  onPressOrder: (orderNumber: string) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const firstItem = item.items?.[0];
  const firstItemName = firstItem?.productNameSnapshot;
  const itemCount = item.items?.length ?? 0;
  const thumbUrl = resolveMediaUrl(
    item.items
      ?.map((it) => it.variant?.product?.images?.[0]?.url)
      .find((u) => Boolean(u)),
  );
  const statusTone = getStatusTone(item.status);
  const dateStr = new Date(item.createdAt).toLocaleDateString();

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPressOrder(item.orderNumber)}
      style={[styles.card, isWide && styles.cardGridItem]}
    >
      <View style={styles.cardRow}>
        <View style={styles.thumbWrap}>
          {thumbUrl && !imgFailed ? (
            <Image
              source={{ uri: thumbUrl }}
              style={styles.thumbImg}
              resizeMode="cover"
              onError={() => setImgFailed(true)}
              {...(Platform.OS === 'web' ? ({ loading: 'lazy' } as object) : {})}
            />
          ) : (
            <View style={styles.thumbFallback}>
              <Ionicons name="gift-outline" size={24} color={COLORS.navy700} />
            </View>
          )}
          {itemCount > 1 ? (
            <View style={styles.moreCountBadge}>
              <Text style={styles.moreCountText}>+{itemCount - 1}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.cardBody}>
          <View style={styles.row}>
            <Text style={styles.orderNum} numberOfLines={1}>
              {item.orderNumber}
            </Text>
            <View
              style={[
                styles.statusPill,
                { backgroundColor: statusTone.bg, borderColor: statusTone.border },
              ]}
            >
              <Text style={[styles.statusText, { color: statusTone.text }]} numberOfLines={1}>
                {item.status.replace(/_/g, ' ')}
              </Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.itemPreview} numberOfLines={1}>
              {firstItemName
                ? `${firstItemName}${itemCount > 1 ? ` + ${itemCount - 1} more` : ''}`
                : 'GiftSolutionOnline Order'}
            </Text>
            <Text style={styles.qtyText}>
              Qty: {itemCount}
            </Text>
          </View>

          <View style={styles.amountMetaRow}>
            <Text style={styles.amountText}>₹{item.grandTotal}</Text>
            <Text style={styles.dateText}>· {dateStr}</Text>
            {item.invoice?.invoiceNumber ? (
              <View style={styles.invoicePill}>
                <Ionicons name="document-text-outline" size={10} color={COLORS.emerald700} />
                <Text style={styles.invoiceTag} numberOfLines={1}>
                  Bill Ready
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.cardFooterRow}>
            <Text style={styles.invoiceCodeText} numberOfLines={1}>
              {item.invoice?.invoiceNumber
                ? item.invoice.invoiceNumber
                : 'Tap to track live status'}
            </Text>
            <View style={styles.actionPill}>
              <Text style={styles.actionPillText}>Track &amp; Bill</Text>
              <Ionicons name="arrow-forward" size={11} color={COLORS.gold400} />
            </View>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
});

export function OrdersScreen({ navigation }: Props) {
  const { width } = useWindowDimensions();
  const isWide = width >= 760;
  const user = useMobileAuthStore((s) => s.user);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [activeTab, setActiveTab] = useState<OrderFilterTab>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const nextCursorRef = useRef<string | null>(null);
  const hasMoreRef = useRef(true);
  const isFetchingRef = useRef(false);
  const sentinelRef = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadInitialOrders = useCallback(
    async (isPullRefresh = false) => {
      if (!user) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (isFetchingRef.current && !isPullRefresh) return;

      isFetchingRef.current = true;
      if (!isPullRefresh) setLoading(true);
      setErrorMsg(null);
      setLoadMoreError(null);

      try {
        const res = await mobileApiFetch<OrderRow[]>(
          `/storefront/orders?limit=${ORDERS_PAGE_SIZE}`,
        );
        if (!mountedRef.current) return;

        if (res.success && Array.isArray(res.data)) {
          const rows = res.data;
          const serverHasMore = res.meta?.hasMore ?? false;
          const serverCursor = res.meta?.nextCursor ?? null;

          setOrders(rows);
          setHasMore(serverHasMore);
          hasMoreRef.current = serverHasMore;
          nextCursorRef.current = serverCursor;
        } else {
          setErrorMsg(formatApiError(res.error, 'Could not load orders.'));
        }
      } catch {
        if (mountedRef.current) {
          setErrorMsg('Unable to reach orders service. Please try again.');
        }
      } finally {
        isFetchingRef.current = false;
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [user],
  );

  const loadMoreOrders = useCallback(async () => {
    if (!user) return;
    if (!hasMoreRef.current || isFetchingRef.current) return;
    const cursor = nextCursorRef.current;
    if (!cursor) {
      hasMoreRef.current = false;
      setHasMore(false);
      return;
    }

    isFetchingRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);

    try {
      const res = await mobileApiFetch<OrderRow[]>(
        `/storefront/orders?limit=${ORDERS_PAGE_SIZE}&cursor=${encodeURIComponent(cursor)}`,
      );
      if (!mountedRef.current) return;

      if (res.success && Array.isArray(res.data)) {
        const rows = res.data;
        const serverHasMore = res.meta?.hasMore ?? false;
        const serverCursor = res.meta?.nextCursor ?? null;

        setOrders((prev) => appendUniqueOrders(prev, rows));
        setHasMore(serverHasMore);
        hasMoreRef.current = serverHasMore;
        nextCursorRef.current = serverCursor;
      } else {
        setLoadMoreError(formatApiError(res.error, 'Failed to load more orders.'));
      }
    } catch {
      if (mountedRef.current) {
        setLoadMoreError('Network error while loading additional orders.');
      }
    } finally {
      isFetchingRef.current = false;
      if (mountedRef.current) {
        setLoadingMore(false);
      }
    }
  }, [user]);

  useEffect(() => {
    void loadInitialOrders(false);
  }, [loadInitialOrders]);

  // Intersection Observer on Web for proactive lazy loading near list bottom
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof IntersectionObserver === 'undefined') return;
    const node = sentinelRef.current as unknown as Element | null;
    if (!node || !hasMore || loading || Boolean(loadMoreError)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMoreOrders();
        }
      },
      { root: null, rootMargin: '220px 0px', threshold: 0.01 },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [hasMore, loading, loadMoreError, orders.length, loadMoreOrders]);

  const handlePressOrder = useCallback(
    (orderNumber: string) => {
      navigation.navigate('TrackOrder', { orderNumber });
    },
    [navigation],
  );

  const handlePressLookup = useCallback(() => {
    navigation.navigate('TrackOrder');
  }, [navigation]);

  const visibleOrders = useMemo(() => {
    if (activeTab === 'all') return orders;
    if (activeTab === 'active') {
      return orders.filter((o) => !COMPLETED_STATUSES.has(o.status));
    }
    return orders.filter((o) => COMPLETED_STATUSES.has(o.status));
  }, [orders, activeTab]);

  const tabCounts = useMemo(() => {
    let activeCount = 0;
    let completedCount = 0;
    for (const o of orders) {
      if (COMPLETED_STATUSES.has(o.status)) completedCount++;
      else activeCount++;
    }
    return { all: orders.length, active: activeCount, completed: completedCount };
  }, [orders]);

  const renderOrderItem = useCallback(
    ({ item }: { item: OrderRow }) => (
      <OrderCard item={item} isWide={isWide} onPressOrder={handlePressOrder} />
    ),
    [handlePressOrder, isWide],
  );

  const keyExtractor = useCallback((item: OrderRow) => item.id, []);

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.msg}>Sign in to view your order history.</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('Auth', undefined)}
          style={styles.btn}
        >
          <Text style={styles.btnText}>Sign In →</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <FlatList
        key={isWide ? 'orders-grid-2' : 'orders-list-1'}
        numColumns={isWide ? 2 : 1}
        columnWrapperStyle={isWide ? styles.gridRow : undefined}
        data={visibleOrders}
        keyExtractor={keyExtractor}
        renderItem={renderOrderItem}
        contentContainerStyle={styles.list}
        initialNumToRender={ORDERS_PAGE_SIZE}
        maxToRenderPerBatch={ORDERS_PAGE_SIZE}
        windowSize={7}
        removeClippedSubviews={Platform.OS !== 'web'}
        onEndReachedThreshold={0.35}
        onEndReached={() => {
          if (!loading && !loadingMore && !loadMoreError && hasMore) {
            void loadMoreOrders();
          }
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadInitialOrders(true);
            }}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerControls}>
            <View style={[styles.topControlsRow, isWide && styles.topControlsRowWide]}>
              <View style={[styles.filterTabsBar, isWide && { flex: 1 }]}>
                {(
                  [
                    { key: 'all', label: 'All', count: tabCounts.all },
                    { key: 'active', label: 'Active', count: tabCounts.active },
                    { key: 'completed', label: 'Completed', count: tabCounts.completed },
                  ] as const
                ).map((tab) => {
                  const selected = activeTab === tab.key;
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      onPress={() => setActiveTab(tab.key)}
                      style={[styles.filterTab, selected && styles.filterTabActive]}
                    >
                      <Text
                        style={[
                          styles.filterTabText,
                          selected && styles.filterTabTextActive,
                        ]}
                      >
                        {tab.label}
                        {orders.length > 0 ? ` (${tab.count})` : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                onPress={handlePressLookup}
                style={[styles.lookupBanner, isWide && styles.lookupBannerWide]}
              >
                <View style={styles.lookupLeft}>
                  <Ionicons name="search-outline" size={14} color={COLORS.navy900} />
                  <Text style={styles.lookupText} numberOfLines={1}>
                    Track another Order ID by phone
                  </Text>
                </View>
                <Text style={styles.lookupCta}>Lookup →</Text>
              </TouchableOpacity>
            </View>

            {errorMsg ? (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{errorMsg}</Text>
                <TouchableOpacity
                  onPress={() => void loadInitialOrders(false)}
                  style={styles.retryBtn}
                >
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <OrdersSkeletonList isWide={isWide} />
          ) : !errorMsg ? (
            <View style={styles.emptyBox}>
              <Text style={styles.msg}>
                {orders.length === 0
                  ? 'You have not placed any orders yet.'
                  : `No ${activeTab} orders loaded yet.`}
              </Text>
              {orders.length > 0 && hasMore ? (
                <TouchableOpacity
                  onPress={() => void loadMoreOrders()}
                  style={styles.retryBtn}
                >
                  <Text style={styles.retryText}>Load Next 10 Orders</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : undefined
        }
        ListFooterComponent={
          orders.length > 0 ? (
            <View style={styles.footerWrap}>
              {loadingMore ? (
                <View style={styles.footerLoadingRow}>
                  <ActivityIndicator size="small" color={COLORS.navy900} />
                  <Text style={styles.footerLoadingText}>Loading more orders...</Text>
                </View>
              ) : null}

              {loadMoreError ? (
                <View style={styles.errBox}>
                  <Text style={styles.errText}>{loadMoreError}</Text>
                  <TouchableOpacity
                    onPress={() => void loadMoreOrders()}
                    style={styles.retryBtn}
                  >
                    <Text style={styles.retryText}>Retry</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {!hasMore && !loadingMore && !loadMoreError ? (
                <Text style={styles.endText}>You&apos;ve reached the end of your orders</Text>
              ) : null}

              {hasMore && !loadMoreError ? (
                <View ref={sentinelRef} style={styles.sentinel} />
              ) : null}
            </View>
          ) : undefined
        }
      />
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
  },
  msg: { color: COLORS.slate500, fontSize: 13, textAlign: 'center', marginTop: 20 },
  btn: {
    marginTop: 14,
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  btnText: { color: COLORS.gold400, fontWeight: '800' },
  list: {
    padding: 12,
    gap: 10,
    width: '100%',
    maxWidth: 1020,
    alignSelf: 'center',
  },
  gridRow: {
    gap: 10,
    justifyContent: 'space-between',
  },
  headerControls: {
    gap: 8,
    marginBottom: 2,
  },
  topControlsRow: {
    gap: 8,
  },
  topControlsRowWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  filterTabsBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    paddingHorizontal: 6,
  },
  filterTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  filterTabActive: {
    borderBottomColor: COLORS.gold500,
  },
  filterTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.slate500,
  },
  filterTabTextActive: {
    color: COLORS.navy900,
    fontWeight: '900',
  },
  lookupBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  lookupBannerWide: {
    flex: 1,
    maxWidth: 420,
  },
  lookupLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lookupText: { fontSize: 12, color: COLORS.slate700, fontWeight: '600', flexShrink: 1 },
  lookupCta: { fontSize: 12, color: COLORS.navy900, fontWeight: '900', flexShrink: 0 },
  emptyBox: { alignItems: 'center', gap: 10, paddingVertical: 16 },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: COLORS.rose50,
    borderWidth: 1,
    borderColor: 'rgba(190, 18, 60, 0.2)',
    borderRadius: 12,
    padding: 12,
  },
  errText: { flex: 1, color: COLORS.rose700, fontSize: 12, fontWeight: '700' },
  retryBtn: {
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryText: { color: COLORS.gold400, fontSize: 11, fontWeight: '800' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    shadowColor: COLORS.navy950,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardGridItem: {
    flex: 1,
    maxWidth: '49.4%',
  },
  cardRow: { flexDirection: 'row', gap: 11, alignItems: 'center' },
  thumbWrap: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: COLORS.navy50,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.navy100,
    flexShrink: 0,
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  moreCountBadge: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    backgroundColor: COLORS.navy900,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  moreCountText: { color: COLORS.gold400, fontSize: 9, fontWeight: '900' },
  cardBody: { flex: 1, minWidth: 0, gap: 4 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  orderNum: {
    fontSize: 13.5,
    fontWeight: '900',
    color: COLORS.navy900,
    flexShrink: 1,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  statusText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.2 },
  itemPreview: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.slate700,
  },
  qtyText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.slate500,
    flexShrink: 0,
  },
  amountMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  amountText: { fontSize: 15, fontWeight: '900', color: COLORS.navy900 },
  dateText: { fontSize: 11, fontWeight: '600', color: COLORS.slate500 },
  invoicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.emerald50,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  invoiceTag: { fontSize: 9.5, fontWeight: '800', color: COLORS.emerald700 },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.slate100,
    paddingTop: 6,
    marginTop: 1,
  },
  invoiceCodeText: {
    flex: 1,
    minWidth: 0,
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.slate500,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    flexShrink: 0,
  },
  actionPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.gold400,
  },
  skeletonStack: { gap: 10 },
  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  skelBlock: { backgroundColor: COLORS.slate200 },
  skelLine: { backgroundColor: COLORS.slate200, borderRadius: 6 },
  footerWrap: { paddingVertical: 10, gap: 8 },
  footerLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  footerLoadingText: { color: COLORS.slate700, fontSize: 12, fontWeight: '600' },
  endText: {
    color: COLORS.slate500,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 8,
  },
  sentinel: { height: 8, width: '100%' },
});
