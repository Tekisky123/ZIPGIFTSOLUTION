import { type ComponentProps, useRef } from 'react';
import {
  Animated,
  Image,
  type ImageSourcePropType,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';

export type StudioServiceTarget = 'shop' | 'hamper' | 'party' | 'quote';

export interface StudioServiceItem {
  title: string;
  sub: string;
  benefit: string;
  ctaLabel: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  bgTone: string;
  target: StudioServiceTarget;
  image: ImageSourcePropType;
}

const USE_NATIVE = Platform.OS !== 'web';

function StudioPromoCard({
  item,
  isWide,
  isCompactPhone,
  onPress,
}: {
  item: StudioServiceItem;
  isWide: boolean;
  isCompactPhone: boolean;
  onPress: (target: StudioServiceTarget) => void;
}) {
  const pressScale = useRef(new Animated.Value(1)).current;
  const imageZoom = useRef(new Animated.Value(1)).current;

  function animatePress(toValue: number) {
    Animated.spring(pressScale, {
      toValue,
      useNativeDriver: USE_NATIVE,
      friction: 7,
      tension: 120,
    }).start();
  }

  function animateHover(toValue: number) {
    Animated.timing(imageZoom, {
      toValue,
      duration: 240,
      useNativeDriver: USE_NATIVE,
    }).start();
  }

  const cardHeight = isWide ? 298 : isCompactPhone ? 238 : 254;
  const photoHeight = isWide ? 162 : isCompactPhone ? 120 : 134;

  return (
    <Animated.View
      style={[
        styles.cardOuter,
        isWide ? styles.cardOuterWide : styles.cardOuterGrid,
        { transform: [{ scale: pressScale }] },
      ]}
    >
      <Pressable
        onPress={() => onPress(item.target)}
        onPressIn={() => animatePress(0.975)}
        onPressOut={() => animatePress(1)}
        onHoverIn={() => animateHover(1.06)}
        onHoverOut={() => animateHover(1)}
        accessibilityRole="button"
        accessibilityLabel={`${item.title} - ${item.sub}`}
        style={({ pressed }) => [
          styles.cardShell,
          { backgroundColor: item.bgTone, minHeight: cardHeight },
          pressed && styles.cardShellPressed,
        ]}
      >
        <View style={styles.topGoldAccent} />

        <View style={styles.cardHeaderBlock}>
          <View style={styles.offerBadge}>
            <Ionicons name={item.icon} size={11} color={COLORS.navy950} />
            <Text style={styles.offerBadgeText} numberOfLines={1}>
              {item.sub}
            </Text>
          </View>

          <Text
            style={[styles.cardTitle, isWide && styles.cardTitleWide]}
            numberOfLines={2}
          >
            {item.title}
          </Text>
          <Text style={styles.cardBenefit} numberOfLines={1}>
            {item.benefit}
          </Text>
        </View>

        <View style={[styles.photoFrame, { height: photoHeight }]}>
          <Animated.View
            style={[styles.photoZoomLayer, { transform: [{ scale: imageZoom }] }]}
          >
            <Image
              source={item.image}
              style={styles.photoImage}
              resizeMode="cover"
            />
          </Animated.View>
          <View style={styles.photoScrim} />
          <View style={styles.ctaPill}>
            <Text style={styles.ctaPillText}>{item.ctaLabel}</Text>
            <Ionicons name="arrow-forward" size={11} color={COLORS.navy950} />
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function ShopStudioShowcase({
  items,
  onSelectService,
  onExploreAll,
}: {
  items: readonly StudioServiceItem[];
  onSelectService: (target: StudioServiceTarget) => void;
  onExploreAll: () => void;
}) {
  const { width } = useWindowDimensions();
  const isWide = width >= 880;
  const isCompactPhone = width < 390;

  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.eyebrowPill}>
            <Ionicons name="sparkles" size={11} color={COLORS.navy950} />
            <Text style={styles.eyebrowText}>CURATED FOR EVERY OCCASION</Text>
          </View>
          <Text style={styles.sectionTitle}>Shop Studio &amp; Gift Studios</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onExploreAll}
          style={styles.explorePill}
        >
          <Text style={styles.exploreText}>Explore all</Text>
          <Ionicons name="arrow-forward" size={13} color={COLORS.navy900} />
        </TouchableOpacity>
      </View>

      <View style={[styles.gridWrap, isWide && styles.gridWrapWide]}>
        {items.map((item) => (
          <StudioPromoCard
            key={item.title}
            item={item}
            isWide={isWide}
            isCompactPhone={isCompactPhone}
            onPress={onSelectService}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.38)',
    gap: 14,
    shadowColor: COLORS.navy950,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  eyebrowPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold100,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 4,
  },
  eyebrowText: {
    color: COLORS.navy950,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  sectionTitle: {
    color: COLORS.navy900,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  explorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold400,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    flexShrink: 0,
  },
  exploreText: {
    color: COLORS.navy950,
    fontSize: 11.5,
    fontWeight: '900',
  },

  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  gridWrapWide: {
    flexWrap: 'nowrap',
    gap: 12,
  },
  cardOuter: {
    borderRadius: 16,
  },
  cardOuterGrid: {
    width: '48.4%',
  },
  cardOuterWide: {
    flex: 1,
    minWidth: 0,
  },
  cardShell: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.35)',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingBottom: 10,
    paddingTop: 12,
    gap: 10,
    shadowColor: COLORS.navy950,
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  cardShellPressed: {
    opacity: 0.94,
  },
  topGoldAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3.5,
    backgroundColor: COLORS.gold500,
  },
  cardHeaderBlock: {
    gap: 5,
  },
  offerBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold400,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  offerBadgeText: {
    color: COLORS.navy950,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.15,
  },
  cardTitle: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: '900',
    lineHeight: 20,
    marginTop: 2,
  },
  cardTitleWide: {
    fontSize: 17,
    lineHeight: 22,
  },
  cardBenefit: {
    color: COLORS.navy100,
    fontSize: 11,
    fontWeight: '600',
  },
  photoFrame: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: COLORS.navy950,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.45)',
    position: 'relative',
  },
  photoZoomLayer: {
    width: '100%',
    height: '100%',
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  photoScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 44,
    backgroundColor: 'rgba(7, 19, 39, 0.36)',
  },
  ctaPill: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold400,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  ctaPillText: {
    color: COLORS.navy950,
    fontSize: 10.5,
    fontWeight: '900',
  },
});
