import { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveMediaUrl } from '../lib/api';
import { DEPARTMENT_IMAGES } from '../lib/banners';
import { COLORS } from '../theme/colors';
import type { MobileCategory } from '../types/catalog';

interface CategoryFilterBarProps {
  categories: MobileCategory[];
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  compactLimit?: number;
}

const OCCASION_DESCRIPTION = 'Occasion-Based Collection';

export function CategoryFilterBar({
  categories,
  selectedCategoryId,
  onSelectCategory,
}: CategoryFilterBarProps) {
  const { width } = useWindowDimensions();
  const isCompact = width < 520;
  const [modalOpen, setModalOpen] = useState(false);
  const [catQuery, setCatQuery] = useState('');
  const [activeRailKey, setActiveRailKey] = useState<string>('ALL');

  const topCategories = useMemo(
    () => categories.filter((c) => !c.parentId && c.slug !== 'test'),
    [categories],
  );

  const mainDepartments = useMemo(
    () => topCategories.filter((c) => c.description !== OCCASION_DESCRIPTION),
    [topCategories],
  );

  const occasionCollections = useMemo(
    () => topCategories.filter((c) => c.description === OCCASION_DESCRIPTION),
    [topCategories],
  );

  const childrenMap = useMemo(() => {
    const map = new Map<string, MobileCategory[]>();
    for (const c of categories) {
      if (c.parentId) {
        const list = map.get(c.parentId) ?? [];
        list.push(c);
        map.set(c.parentId, list);
      }
    }
    return map;
  }, [categories]);

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const selectedCategory = selectedCategoryId ? categoryById.get(selectedCategoryId) ?? null : null;
  const selectedParent =
    selectedCategory?.parentId ? categoryById.get(selectedCategory.parentId) ?? null : null;

  const activeParentId =
    selectedCategory?.parentId ??
    (topCategories.some((c) => c.id === selectedCategoryId) ? selectedCategoryId : '');

  const activeSubcategories = activeParentId ? childrenMap.get(activeParentId) ?? [] : [];

  useEffect(() => {
    if (!modalOpen) return;
    if (selectedCategory) {
      if (selectedCategory.description === OCCASION_DESCRIPTION) {
        setActiveRailKey('OCCASIONS');
      } else if (selectedParent) {
        setActiveRailKey(selectedParent.id);
      } else {
        setActiveRailKey(selectedCategory.id);
      }
    } else if (mainDepartments[0]) {
      setActiveRailKey(mainDepartments[0].id);
    } else {
      setActiveRailKey('OCCASIONS');
    }
  }, [modalOpen, selectedCategory, selectedParent, mainDepartments]);

  const searchMatches = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return [];
    return categories
      .filter((c) => c.slug !== 'test' && c.name.toLowerCase().includes(q))
      .map((c) => ({
        category: c,
        parent: c.parentId ? categoryById.get(c.parentId) ?? null : null,
      }))
      .slice(0, 40);
  }, [categories, catQuery, categoryById]);

  const focusedDepartment =
    mainDepartments.find((d) => d.id === activeRailKey) ?? mainDepartments[0] ?? null;
  const focusedSubs = focusedDepartment ? childrenMap.get(focusedDepartment.id) ?? [] : [];

  function choose(categoryId: string) {
    onSelectCategory(categoryId);
    setModalOpen(false);
    setCatQuery('');
  }

  const triggerLabel = selectedCategory
    ? selectedParent
      ? `${selectedParent.name} › ${selectedCategory.name}`
      : selectedCategory.name
    : 'All Categories';

  return (
    <View style={styles.root}>
      {/* Clean single trigger bar — zero horizontal scrolling clutter */}
      <View style={styles.triggerRow}>
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => setModalOpen(true)}
          style={[styles.selectorBtn, selectedCategory && styles.selectorBtnActive]}
        >
          <View style={styles.selectorIconBox}>
            <Ionicons name="grid" size={14} color={COLORS.navy950} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.selectorEyebrow}>CATEGORY</Text>
            <Text style={styles.selectorValue} numberOfLines={1}>
              {triggerLabel}
            </Text>
          </View>
          <View style={styles.selectorCountPill}>
            <Text style={styles.selectorCountText}>
              {topCategories.length}
            </Text>
            <Ionicons name="chevron-down" size={13} color={COLORS.gold400} />
          </View>
        </TouchableOpacity>

        {selectedCategory ? (
          <TouchableOpacity
            onPress={() => onSelectCategory('')}
            style={styles.clearBtn}
            accessibilityLabel="Clear category filter"
          >
            <Ionicons name="close" size={15} color={COLORS.navy900} />
            <Text style={styles.clearBtnText}>Reset</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Only shows child subcategories when a department is chosen, wrapped cleanly */}
      {activeSubcategories.length > 0 ? (
        <View style={styles.subRibbon}>
          <TouchableOpacity
            onPress={() => onSelectCategory(activeParentId)}
            style={[
              styles.subPill,
              selectedCategoryId === activeParentId && styles.subPillActive,
            ]}
          >
            <Text
              style={[
                styles.subPillText,
                selectedCategoryId === activeParentId && styles.subPillTextActive,
              ]}
            >
              All ({activeSubcategories.length})
            </Text>
          </TouchableOpacity>
          {activeSubcategories.slice(0, 8).map((sub) => {
            const active = selectedCategoryId === sub.id;
            return (
              <TouchableOpacity
                key={sub.id}
                onPress={() => onSelectCategory(sub.id)}
                style={[styles.subPill, active && styles.subPillActive]}
              >
                <Text style={[styles.subPillText, active && styles.subPillTextActive]}>
                  {sub.name}
                </Text>
              </TouchableOpacity>
            );
          })}
          {activeSubcategories.length > 8 ? (
            <TouchableOpacity onPress={() => setModalOpen(true)} style={styles.subMoreBtn}>
              <Text style={styles.subMoreText}>+{activeSubcategories.length - 8} more →</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {/* Master-Detail Category Explorer Modal */}
      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={[styles.modalBackdrop, isCompact && styles.modalBackdropCompact]}>
          <View style={[styles.modalSheet, isCompact && styles.modalSheetCompact]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Browse All Gift Categories</Text>
                <Text style={styles.modalSub}>
                  {mainDepartments.length} Departments · {occasionCollections.length} Occasions
                </Text>
              </View>
              <TouchableOpacity onPress={() => setModalOpen(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={18} color={COLORS.white} />
              </TouchableOpacity>
            </View>

            {/* Instant Search Across All 130 Categories & Subcategories */}
            <View style={styles.modalSearchWrap}>
              <Ionicons name="search" size={16} color={COLORS.slate400} />
              <TextInput
                value={catQuery}
                onChangeText={setCatQuery}
                placeholder="Search watches, wedding, balloon, mug, doctor..."
                placeholderTextColor={COLORS.slate400}
                style={[
                  styles.modalSearchInput,
                  Platform.OS === 'web' && ({ outlineWidth: 0, outlineStyle: 'none' } as never),
                ]}
              />
              {catQuery.length > 0 ? (
                <TouchableOpacity onPress={() => setCatQuery('')}>
                  <Ionicons name="close-circle" size={16} color={COLORS.slate400} />
                </TouchableOpacity>
              ) : null}
            </View>

            {catQuery.trim().length > 0 ? (
              <ScrollView style={styles.searchResultsScroll} contentContainerStyle={styles.searchResultsContent}>
                {searchMatches.length === 0 ? (
                  <Text style={styles.emptySearch}>
                    No category found for &ldquo;{catQuery.trim()}&rdquo;.
                  </Text>
                ) : (
                  searchMatches.map(({ category: item, parent }) => {
                    const active = selectedCategoryId === item.id;
                    return (
                      <TouchableOpacity
                        key={item.id}
                        onPress={() => choose(item.id)}
                        style={[styles.searchMatchRow, active && styles.searchMatchRowActive]}
                      >
                        <View style={{ flex: 1 }}>
                          {parent ? (
                            <Text style={styles.searchMatchParent}>{parent.name}</Text>
                          ) : (
                            <Text style={styles.searchMatchParent}>
                              {item.description === OCCASION_DESCRIPTION
                                ? 'Occasion Collection'
                                : 'Department'}
                            </Text>
                          )}
                          <Text
                            style={[
                              styles.searchMatchTitle,
                              active && { color: COLORS.gold400 },
                            ]}
                          >
                            {item.name}
                          </Text>
                        </View>
                        <Ionicons
                          name="arrow-forward-circle"
                          size={18}
                          color={active ? COLORS.gold400 : COLORS.navy700}
                        />
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            ) : (
              /* 2-Column Master-Detail Browser (Zepto / Flipkart / Amazon style) */
              <View style={styles.splitPane}>
                {/* Left Rail: All + Departments + Occasions */}
                <ScrollView
                  style={[styles.leftRail, isCompact && styles.leftRailCompact]}
                  contentContainerStyle={styles.leftRailContent}
                >
                  <TouchableOpacity
                    onPress={() => choose('')}
                    style={[
                      styles.railItem,
                      isCompact && styles.railItemCompact,
                      !selectedCategoryId && styles.railItemSelected,
                    ]}
                  >
                    <View style={styles.railThumbPlaceholder}>
                      <Ionicons name="apps" size={16} color={COLORS.gold400} />
                    </View>
                    <Text
                      style={[
                        styles.railItemText,
                        isCompact && styles.railItemTextCompact,
                        !selectedCategoryId && styles.railItemTextSelected,
                      ]}
                      numberOfLines={2}
                    >
                      All Gifts
                    </Text>
                  </TouchableOpacity>

                  <Text style={[styles.railSectionLabel, isCompact && styles.railSectionLabelCompact]}>
                    {isCompact ? 'SHOP' : 'DEPARTMENTS'}
                  </Text>
                  {mainDepartments.map((dept) => {
                    const focused = activeRailKey === dept.id;
                    const remoteThumb = resolveMediaUrl(dept.imageUrl);
                    const localThumb = DEPARTMENT_IMAGES[dept.slug];
                    return (
                      <TouchableOpacity
                        key={dept.id}
                        onPress={() => setActiveRailKey(dept.id)}
                        style={[
                          styles.railItem,
                          isCompact && styles.railItemCompact,
                          focused && styles.railItemFocused,
                        ]}
                      >
                        {focused ? <View style={styles.railActiveBar} /> : null}
                        {remoteThumb ? (
                          <Image source={{ uri: remoteThumb }} style={styles.railThumb} resizeMode="cover" />
                        ) : localThumb ? (
                          <Image source={localThumb} style={styles.railThumb} resizeMode="cover" />
                        ) : (
                          <View style={styles.railThumbPlaceholder}>
                            <Ionicons name="gift-outline" size={15} color={COLORS.navy700} />
                          </View>
                        )}
                        <Text
                          style={[
                            styles.railItemText,
                            isCompact && styles.railItemTextCompact,
                            focused && styles.railItemTextFocused,
                          ]}
                          numberOfLines={2}
                        >
                          {dept.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  {occasionCollections.length > 0 ? (
                    <>
                      <Text style={[styles.railSectionLabel, isCompact && styles.railSectionLabelCompact]}>
                        {isCompact ? 'MOMENTS' : 'SHOP BY'}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setActiveRailKey('OCCASIONS')}
                        style={[
                          styles.railItem,
                          isCompact && styles.railItemCompact,
                          activeRailKey === 'OCCASIONS' && styles.railItemFocused,
                        ]}
                      >
                        {activeRailKey === 'OCCASIONS' ? (
                          <View style={styles.railActiveBar} />
                        ) : null}
                        <View
                          style={[
                            styles.railThumbPlaceholder,
                            { backgroundColor: COLORS.gold100 },
                          ]}
                        >
                          <Ionicons name="sparkles" size={15} color={COLORS.gold700} />
                        </View>
                        <Text
                          style={[
                            styles.railItemText,
                            isCompact && styles.railItemTextCompact,
                            activeRailKey === 'OCCASIONS' && styles.railItemTextFocused,
                          ]}
                          numberOfLines={2}
                        >
                          Occasions ({occasionCollections.length})
                        </Text>
                      </TouchableOpacity>
                    </>
                  ) : null}
                </ScrollView>

                {/* Right Detail Pane */}
                <ScrollView style={styles.rightPane} contentContainerStyle={styles.rightPaneContent}>
                  {activeRailKey === 'OCCASIONS' ? (
                    <>
                      <Text style={styles.rightEyebrow}>CURATED FOR EVERY MOMENT</Text>
                      <Text style={styles.rightHeading}>Occasion &amp; Recipient Gifts</Text>
                      <View style={[styles.tileGrid, isCompact && styles.tileListCompact]}>
                        {occasionCollections.map((occ) => {
                          const active = selectedCategoryId === occ.id;
                          return (
                            <TouchableOpacity
                              key={occ.id}
                              onPress={() => choose(occ.id)}
                              style={[
                                styles.subTile,
                                isCompact && styles.subTileCompact,
                                active && styles.subTileActive,
                              ]}
                            >
                              <Text
                                style={[styles.subTileText, active && styles.subTileTextActive]}
                              >
                                {occ.name}
                              </Text>
                              <Ionicons
                                name="chevron-forward"
                                size={14}
                                color={active ? COLORS.gold400 : COLORS.slate400}
                              />
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </>
                  ) : focusedDepartment ? (
                    <>
                      {resolveMediaUrl(focusedDepartment.imageUrl) ||
                      DEPARTMENT_IMAGES[focusedDepartment.slug] ? (
                        <View style={styles.deptHero}>
                          <Image
                            source={
                              resolveMediaUrl(focusedDepartment.imageUrl)
                                ? { uri: resolveMediaUrl(focusedDepartment.imageUrl)! }
                                : DEPARTMENT_IMAGES[focusedDepartment.slug]
                            }
                            style={styles.deptHeroImg}
                            resizeMode="cover"
                          />
                          <View style={styles.deptHeroOverlay}>
                            <Text style={styles.deptHeroTitle}>{focusedDepartment.name}</Text>
                          </View>
                        </View>
                      ) : (
                        <Text style={styles.rightHeading}>{focusedDepartment.name}</Text>
                      )}

                      <TouchableOpacity
                        onPress={() => choose(focusedDepartment.id)}
                        style={styles.viewAllDeptBtn}
                      >
                        <Text style={styles.viewAllDeptText}>
                          View All in {focusedDepartment.name} →
                        </Text>
                      </TouchableOpacity>

                      {focusedSubs.length > 0 ? (
                        <>
                          <Text style={styles.rightSubLabel}>
                            SUBCATEGORIES ({focusedSubs.length})
                          </Text>
                          <View style={[styles.tileGrid, isCompact && styles.tileListCompact]}>
                            {focusedSubs.map((sub) => {
                              const active = selectedCategoryId === sub.id;
                              return (
                                <TouchableOpacity
                                  key={sub.id}
                                  onPress={() => choose(sub.id)}
                                  style={[
                                    styles.subTile,
                                    isCompact && styles.subTileCompact,
                                    active && styles.subTileActive,
                                  ]}
                                >
                                  <Text
                                    style={[styles.subTileText, active && styles.subTileTextActive]}
                                  >
                                    {sub.name}
                                  </Text>
                                  <Ionicons
                                    name="chevron-forward"
                                    size={14}
                                    color={active ? COLORS.gold400 : COLORS.slate400}
                                  />
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </>
                      ) : (
                        <Text style={styles.noSubsHint}>
                          Tap &ldquo;View All&rdquo; above to see all gifts in{' '}
                          {focusedDepartment.name}.
                        </Text>
                      )}
                    </>
                  ) : null}
                </ScrollView>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  triggerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectorBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.navy900,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.navy800,
  },
  selectorBtnActive: {
    borderColor: COLORS.gold500,
  },
  selectorIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorEyebrow: {
    color: COLORS.gold400,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  selectorValue: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '800',
  },
  selectorCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.navy800,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  selectorCountText: {
    color: COLORS.gold400,
    fontSize: 11,
    fontWeight: '800',
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.slate100,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 11,
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.navy900,
  },
  subRibbon: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    backgroundColor: COLORS.gold50,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  subPillActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.navy900,
  },
  subPillText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  subPillTextActive: { color: COLORS.gold400 },
  subMoreBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  subMoreText: { fontSize: 11, fontWeight: '800', color: COLORS.navy700 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 39, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  modalBackdropCompact: {
    padding: 6,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 720,
    height: '82%',
    maxHeight: 620,
    backgroundColor: COLORS.white,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  modalSheetCompact: {
    height: '90%',
    maxHeight: 740,
    borderRadius: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalTitle: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  modalSub: { color: COLORS.gold400, fontSize: 11, fontWeight: '600', marginTop: 1 },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.navy800,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 12,
    height: 40,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: COLORS.cream,
  },
  modalSearchInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
    fontSize: 13,
    color: COLORS.navy900,
  },
  searchResultsScroll: { flex: 1 },
  searchResultsContent: { padding: 12, paddingTop: 0, gap: 6 },
  emptySearch: { textAlign: 'center', color: COLORS.slate500, fontSize: 13, paddingVertical: 24 },
  searchMatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.white,
  },
  searchMatchRowActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.navy900,
  },
  searchMatchParent: { fontSize: 10, fontWeight: '700', color: COLORS.gold700 },
  searchMatchTitle: { fontSize: 13, fontWeight: '800', color: COLORS.navy900, marginTop: 1 },
  splitPane: {
    flex: 1,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.slate200,
  },
  leftRail: {
    width: 220,
    backgroundColor: COLORS.cream,
    borderRightWidth: 1,
    borderRightColor: COLORS.slate200,
  },
  leftRailCompact: {
    width: 90,
  },
  leftRailContent: { padding: 6, gap: 4, paddingBottom: 20 },
  railSectionLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.slate500,
    letterSpacing: 0.7,
    paddingHorizontal: 8,
    paddingTop: 10,
    paddingBottom: 2,
  },
  railSectionLabelCompact: {
    textAlign: 'center',
    paddingHorizontal: 2,
    fontSize: 8,
  },
  railItem: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  railItemCompact: {
    flexDirection: 'column',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  railItemSelected: {
    backgroundColor: COLORS.navy900,
  },
  railItemFocused: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  railActiveBar: {
    position: 'absolute',
    left: 0,
    top: 6,
    bottom: 6,
    width: 3,
    borderRadius: 99,
    backgroundColor: COLORS.gold500,
  },
  railThumb: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.navy50,
  },
  railThumbPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.navy900,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railItemText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.navy900,
    lineHeight: 14,
  },
  railItemTextCompact: {
    flex: 0,
    fontSize: 10,
    lineHeight: 12,
    textAlign: 'center',
  },
  railItemTextSelected: { color: COLORS.gold400, fontWeight: '800' },
  railItemTextFocused: { color: COLORS.navy950, fontWeight: '800' },
  rightPane: { flex: 1, backgroundColor: COLORS.white },
  rightPaneContent: { padding: 12, gap: 10, paddingBottom: 24 },
  deptHero: {
    height: 92,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: COLORS.navy900,
  },
  deptHeroImg: { width: '100%', height: '100%' },
  deptHeroOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 10,
    backgroundColor: 'rgba(7, 19, 39, 0.72)',
  },
  deptHeroTitle: { color: COLORS.white, fontSize: 14, fontWeight: '800' },
  rightEyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.gold700, letterSpacing: 0.6 },
  rightHeading: { fontSize: 15, fontWeight: '800', color: COLORS.navy900 },
  viewAllDeptBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  viewAllDeptText: { color: COLORS.gold400, fontSize: 12, fontWeight: '800' },
  rightSubLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.slate500,
    letterSpacing: 0.6,
    marginTop: 2,
  },
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tileListCompact: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    gap: 7,
  },
  subTile: {
    width: '48.5%',
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    backgroundColor: COLORS.cream,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  subTileCompact: {
    width: '100%',
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  subTileActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.gold500,
  },
  subTileText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.navy900,
    lineHeight: 16,
  },
  subTileTextActive: { color: COLORS.gold400, fontWeight: '800' },
  noSubsHint: { fontSize: 12, color: COLORS.slate500, lineHeight: 17 },
});
