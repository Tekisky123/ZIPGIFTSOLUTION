import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  type ImageSourcePropType,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DELIVERED_SAMPLE_IMAGES, DEPARTMENT_IMAGES } from '../lib/banners';
import { COLORS } from '../theme/colors';

export type PromoSceneType =
  | 'gift-sale'
  | 'photo-quote'
  | 'custom-hamper'
  | 'event-setup'
  | 'surprise-express';

export interface PromoBannerSlide {
  id: string;
  scene: PromoSceneType;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  highlightTag: string;
  target: 'shop' | 'hamper' | 'party' | 'quote';
  image: ImageSourcePropType;
  /** Optional animated GIF/WebP or poster URI when remote motion asset is provided */
  animatedMediaUri?: string;
}

const USE_NATIVE = Platform.OS !== 'web';

interface Props {
  slide: PromoBannerSlide;
  width: number;
  height: number;
  isActive: boolean;
  isAnimating: boolean;
  onPressCta: () => void;
}

/**
 * Renders the internal video-like looping motion scene inside a single promotional banner.
 * Cleanly separated from outer carousel slide transitions and paused automatically when
 * off-screen, inactive, or paused by the user.
 */
export function AnimatedPromoBannerScene({
  slide,
  width,
  height,
  isActive,
  isAnimating,
  onPressCta,
}: Props) {
  // Continuous motion channels
  const bgPulse = useRef(new Animated.Value(0)).current;
  const sheenProgress = useRef(new Animated.Value(0)).current;
  const floatA = useRef(new Animated.Value(0)).current;
  const floatB = useRef(new Animated.Value(0)).current;
  const spinSlow = useRef(new Animated.Value(0)).current;
  const sparklePulse = useRef(new Animated.Value(0)).current;
  const balloonRise = useRef(new Animated.Value(0)).current;
  const textReveal = useRef(new Animated.Value(1)).current;

  // Entrance transition when slide becomes active
  useEffect(() => {
    if (!isActive) return;
    textReveal.setValue(0);
    Animated.timing(textReveal, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE,
    }).start();
  }, [isActive, textReveal]);

  // Seamless looping content animations — active ONLY when this slide is visible & playing
  useEffect(() => {
    if (!isActive || !isAnimating) {
      return;
    }

    const bgLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bgPulse, {
          toValue: 1,
          duration: 5200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(bgPulse, {
          toValue: 0,
          duration: 5200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );

    const sheenLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sheenProgress, {
          toValue: 1,
          duration: 2100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.delay(1700),
        Animated.timing(sheenProgress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );

    const floatALoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatA, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(floatA, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );

    const floatBLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatB, {
          toValue: 1,
          duration: 1450,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(floatB, {
          toValue: 0,
          duration: 1450,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );

    const spinLoop = Animated.loop(
      Animated.timing(spinSlow, {
        toValue: 1,
        duration: 9000,
        easing: Easing.linear,
        useNativeDriver: USE_NATIVE,
      }),
    );

    const sparkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparklePulse, {
          toValue: 1,
          duration: 950,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(sparklePulse, {
          toValue: 0,
          duration: 950,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );

    const riseLoop = Animated.loop(
      Animated.timing(balloonRise, {
        toValue: 1,
        duration: 3600,
        easing: Easing.linear,
        useNativeDriver: USE_NATIVE,
      }),
    );

    bgLoop.start();
    sheenLoop.start();
    floatALoop.start();
    floatBLoop.start();
    spinLoop.start();
    sparkleLoop.start();
    riseLoop.start();

    return () => {
      bgLoop.stop();
      sheenLoop.stop();
      floatALoop.stop();
      floatBLoop.stop();
      spinLoop.stop();
      sparkleLoop.stop();
      riseLoop.stop();
    };
  }, [
    isActive,
    isAnimating,
    bgPulse,
    sheenProgress,
    floatA,
    floatB,
    spinSlow,
    sparklePulse,
    balloonRise,
  ]);

  const bgScale = bgPulse.interpolate({ inputRange: [0, 1], outputRange: [1.02, 1.1] });
  const bgTranslateX = bgPulse.interpolate({ inputRange: [0, 1], outputRange: [-6, 6] });
  const sheenTranslateX = sheenProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, Math.max(360, width + 120)],
  });
  const floatAY = floatA.interpolate({ inputRange: [0, 1], outputRange: [4, -7] });
  const floatARotate = floatA.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '4deg'] });
  const floatBY = floatB.interpolate({ inputRange: [0, 1], outputRange: [-5, 6] });
  const ringRotate = spinSlow.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const sparkleScale = sparklePulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.25] });
  const sparkleOpacity = sparklePulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  const scanLineY = floatB.interpolate({ inputRange: [0, 1], outputRange: [4, 62] });
  const riseY = balloonRise.interpolate({ inputRange: [0, 1], outputRange: [34, -44] });
  const riseOpacity = balloonRise.interpolate({
    inputRange: [0, 0.15, 0.85, 1],
    outputRange: [0, 1, 1, 0],
  });
  const textTranslateY = textReveal.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });

  const isCompact = width < 380;

  return (
    <View style={[styles.slideRoot, { width, height }]}>
      {/* Layer 1: Ken Burns Parallax Backdrop (or optional animated GIF/WebP asset) */}
      <Animated.Image
        source={slide.animatedMediaUri ? { uri: slide.animatedMediaUri } : slide.image}
        style={[
          styles.backdropImg,
          { transform: [{ scale: bgScale }, { translateX: bgTranslateX }] },
        ]}
        resizeMode="cover"
      />
      <View style={styles.gradientScrim} />

      {/* Layer 2: Moving Golden Satin Ribbon / Light Sheen Sweep */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.sheenRibbon,
          {
            transform: [{ translateX: sheenTranslateX }, { rotate: '-20deg' }],
          },
        ]}
      />

      {/* Decorative Moving Corner Ribbons */}
      <Animated.View
        pointerEvents="none"
        style={[styles.ribbonArcTop, { transform: [{ translateY: floatBY }] }]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.ribbonArcBottom, { transform: [{ translateY: floatAY }] }]}
      />

      {/* Layer 3 + 4: Foreground Layout — Promo Copy (Left) + Animated Visual Stage (Right) */}
      <View style={styles.contentRow}>
        <Animated.View
          style={[
            styles.copyCol,
            {
              opacity: textReveal,
              transform: [{ translateY: textTranslateY }],
            },
          ]}
        >
          <View style={styles.badge}>
            <View style={styles.liveDot} />
            <Text style={styles.badgeText} numberOfLines={1}>
              {slide.badge}
            </Text>
          </View>

          <Text style={[styles.title, isCompact && styles.titleCompact]} numberOfLines={2}>
            {slide.title}
          </Text>

          <Text style={styles.subtitle} numberOfLines={2}>
            {slide.subtitle}
          </Text>

          <TouchableOpacity activeOpacity={0.9} onPress={onPressCta} style={styles.ctaBtn}>
            <Text style={styles.ctaBtnText}>{slide.ctaLabel}</Text>
            <Ionicons name="arrow-forward" size={14} color={COLORS.navy950} />
          </TouchableOpacity>
        </Animated.View>

        {/* Right Animated Focal Scene */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onPressCta}
          accessibilityRole="button"
          accessibilityLabel={slide.ctaLabel}
          style={[styles.stageCol, isCompact && styles.stageColCompact]}
        >
          {/* Rotating Sunburst Halo Ring */}
          <Animated.View
            style={[styles.rotatingHalo, { transform: [{ rotate: ringRotate }] }]}
          />

          {/* Orbiting Sparkling Effects */}
          <Animated.View
            style={[
              styles.sparkleTopLeft,
              { opacity: sparkleOpacity, transform: [{ scale: sparkleScale }] },
            ]}
          >
            <Ionicons name="sparkles" size={14} color={COLORS.gold400} />
          </Animated.View>
          <Animated.View
            style={[
              styles.sparkleBottomRight,
              {
                opacity: sparkleOpacity,
                transform: [{ scale: sparkleScale }, { rotate: floatARotate }],
              },
            ]}
          >
            <Ionicons name="star" size={12} color={COLORS.gold100} />
          </Animated.View>

          {slide.scene === 'gift-sale' ? (
            <View style={styles.sceneInner}>
              <Animated.View
                style={[
                  styles.floatingThumbLeft,
                  { transform: [{ translateY: floatBY }] },
                ]}
              >
                <Image
                  source={DEPARTMENT_IMAGES.watches}
                  style={styles.miniThumbImg}
                  resizeMode="cover"
                />
              </Animated.View>

              <Animated.View
                style={[
                  styles.giftBoxStage,
                  { transform: [{ translateY: floatAY }, { rotate: floatARotate }] },
                ]}
              >
                <View style={styles.giftBoxLid} />
                <View style={styles.giftBoxBody}>
                  <View style={styles.giftRibbonVertical} />
                  <View style={styles.giftRibbonHorizontal} />
                  <Ionicons name="gift" size={32} color={COLORS.navy950} />
                </View>
              </Animated.View>

              <Animated.View
                style={[
                  styles.offerTagPill,
                  { transform: [{ translateY: floatBY }] },
                ]}
              >
                <Text style={styles.offerTagText}>{slide.highlightTag}</Text>
              </Animated.View>
            </View>
          ) : slide.scene === 'photo-quote' ? (
            <View style={styles.sceneInner}>
              <Animated.View
                style={[
                  styles.polaroidFrame,
                  { transform: [{ translateY: floatAY }, { rotate: floatARotate }] },
                ]}
              >
                <Image
                  source={DELIVERED_SAMPLE_IMAGES.resinArt}
                  style={styles.polaroidPhoto}
                  resizeMode="cover"
                />
                <Animated.View
                  style={[styles.scanLaser, { transform: [{ translateY: scanLineY }] }]}
                />
              </Animated.View>
              <Animated.View
                style={[
                  styles.offerTagPill,
                  { transform: [{ translateY: floatBY }] },
                ]}
              >
                <Ionicons name="camera" size={11} color={COLORS.navy950} />
                <Text style={styles.offerTagText}>{slide.highlightTag}</Text>
              </Animated.View>
            </View>
          ) : slide.scene === 'custom-hamper' ? (
            <View style={styles.sceneInner}>
              <Animated.View
                style={[
                  styles.floatingThumbLeft,
                  { transform: [{ translateY: floatBY }] },
                ]}
              >
                <Image
                  source={DEPARTMENT_IMAGES['teddy-bears']}
                  style={styles.miniThumbImg}
                  resizeMode="cover"
                />
              </Animated.View>
              <Animated.View
                style={[
                  styles.floatingThumbRight,
                  { transform: [{ translateY: floatAY }] },
                ]}
              >
                <Image
                  source={DELIVERED_SAMPLE_IMAGES.handmadeCard}
                  style={styles.miniThumbImg}
                  resizeMode="cover"
                />
              </Animated.View>
              <Animated.View
                style={[
                  styles.hamperCenterOrb,
                  { transform: [{ translateY: floatAY }, { rotate: floatARotate }] },
                ]}
              >
                <Ionicons name="cube" size={30} color={COLORS.navy950} />
              </Animated.View>
              <Animated.View
                style={[styles.offerTagPill, { transform: [{ translateY: floatBY }] }]}
              >
                <Text style={styles.offerTagText}>{slide.highlightTag}</Text>
              </Animated.View>
            </View>
          ) : slide.scene === 'event-setup' ? (
            <View style={styles.sceneInner}>
              <Animated.View
                style={[
                  styles.balloonGold,
                  { opacity: riseOpacity, transform: [{ translateY: riseY }] },
                ]}
              />
              <Animated.View
                style={[
                  styles.balloonRose,
                  { opacity: riseOpacity, transform: [{ translateY: floatBY }] },
                ]}
              />
              <Animated.View
                style={[
                  styles.hamperCenterOrb,
                  { transform: [{ translateY: floatAY }, { rotate: floatARotate }] },
                ]}
              >
                <Ionicons name="sparkles" size={28} color={COLORS.navy950} />
              </Animated.View>
              <Animated.View
                style={[styles.offerTagPill, { transform: [{ translateY: floatBY }] }]}
              >
                <Text style={styles.offerTagText}>{slide.highlightTag}</Text>
              </Animated.View>
            </View>
          ) : (
            <View style={styles.sceneInner}>
              <Animated.View
                style={[
                  styles.hamperCenterOrb,
                  { transform: [{ translateY: floatAY }, { rotate: floatARotate }] },
                ]}
              >
                <Ionicons name="flash" size={30} color={COLORS.navy950} />
              </Animated.View>
              <Animated.View
                style={[
                  styles.floatingHeartPill,
                  { transform: [{ translateY: floatBY }] },
                ]}
              >
                <Ionicons name="heart" size={14} color={COLORS.rose700} />
              </Animated.View>
              <Animated.View
                style={[styles.offerTagPill, { transform: [{ translateY: floatBY }] }]}
              >
                <Text style={styles.offerTagText}>{slide.highlightTag}</Text>
              </Animated.View>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slideRoot: {
    overflow: 'hidden',
    backgroundColor: COLORS.navy950,
    justifyContent: 'center',
  },
  backdropImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  gradientScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(7, 19, 39, 0.72)',
  },
  sheenRibbon: {
    position: 'absolute',
    top: -40,
    bottom: -40,
    width: 64,
    backgroundColor: 'rgba(250, 204, 21, 0.14)',
  },
  ribbonArcTop: {
    position: 'absolute',
    top: -24,
    right: 22,
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 1.5,
    borderColor: 'rgba(250, 204, 21, 0.22)',
  },
  ribbonArcBottom: {
    position: 'absolute',
    bottom: -36,
    right: 70,
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  contentRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 34,
    gap: 10,
  },
  copyCol: {
    flex: 1,
    minWidth: 0,
    gap: 6,
    justifyContent: 'center',
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(234, 179, 8, 0.2)',
    borderColor: COLORS.gold400,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.gold400,
  },
  badgeText: {
    color: COLORS.gold400,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  title: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 24,
  },
  titleCompact: {
    fontSize: 17,
    lineHeight: 21,
  },
  subtitle: {
    color: COLORS.navy100,
    fontSize: 11,
    lineHeight: 16,
  },
  ctaBtn: {
    alignSelf: 'flex-start',
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.gold500,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
  },
  ctaBtnText: {
    color: COLORS.navy950,
    fontSize: 12,
    fontWeight: '900',
  },

  stageCol: {
    width: 116,
    height: 130,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageColCompact: {
    width: 96,
    height: 118,
  },
  rotatingHalo: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(250, 204, 21, 0.55)',
    backgroundColor: 'rgba(234, 179, 8, 0.08)',
  },
  sparkleTopLeft: {
    position: 'absolute',
    top: 6,
    left: 6,
  },
  sparkleBottomRight: {
    position: 'absolute',
    bottom: 22,
    right: 4,
  },
  sceneInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftBoxStage: {
    alignItems: 'center',
  },
  giftBoxLid: {
    width: 62,
    height: 12,
    borderRadius: 4,
    backgroundColor: COLORS.gold400,
    borderWidth: 1.5,
    borderColor: COLORS.navy950,
    marginBottom: -2,
    zIndex: 2,
  },
  giftBoxBody: {
    width: 56,
    height: 52,
    borderRadius: 10,
    backgroundColor: COLORS.gold500,
    borderWidth: 1.5,
    borderColor: COLORS.navy950,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  giftRibbonVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 8,
    backgroundColor: 'rgba(190, 18, 60, 0.35)',
  },
  giftRibbonHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 8,
    backgroundColor: 'rgba(190, 18, 60, 0.35)',
  },
  floatingThumbLeft: {
    position: 'absolute',
    top: -12,
    left: -18,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: COLORS.gold400,
    overflow: 'hidden',
    backgroundColor: COLORS.white,
    zIndex: 3,
  },
  floatingThumbRight: {
    position: 'absolute',
    top: 8,
    right: -18,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: COLORS.white,
    overflow: 'hidden',
    backgroundColor: COLORS.white,
    zIndex: 3,
  },
  miniThumbImg: {
    width: '100%',
    height: '100%',
  },
  offerTagPill: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.gold400,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: COLORS.navy950,
  },
  offerTagText: {
    color: COLORS.navy950,
    fontSize: 9,
    fontWeight: '900',
  },
  polaroidFrame: {
    width: 68,
    height: 72,
    borderRadius: 10,
    padding: 4,
    paddingBottom: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.gold400,
    overflow: 'hidden',
  },
  polaroidPhoto: {
    width: '100%',
    height: '100%',
    borderRadius: 6,
  },
  scanLaser: {
    position: 'absolute',
    left: 4,
    right: 4,
    height: 2.5,
    backgroundColor: COLORS.gold400,
  },
  hamperCenterOrb: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: COLORS.gold500,
    borderWidth: 2,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balloonGold: {
    position: 'absolute',
    top: -10,
    left: -14,
    width: 22,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.gold400,
    borderWidth: 1.5,
    borderColor: COLORS.white,
  },
  balloonRose: {
    position: 'absolute',
    top: -4,
    right: -12,
    width: 20,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.rose700,
    borderWidth: 1.5,
    borderColor: COLORS.white,
  },
  floatingHeartPill: {
    position: 'absolute',
    top: -10,
    right: -10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.gold400,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
