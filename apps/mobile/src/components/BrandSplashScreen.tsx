import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GS_BRAND_LOGO } from '../lib/banners';

const TOP_RIBBON_ART = require('../../assets/splash-top-ribbon.png');
const BOTTOM_GIFTS_ART = require('../../assets/splash-bottom-gifts.png');

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const SPLASH_BG = '#001329';
const GOLD_PRIMARY = '#F6D365';
const GOLD_ACCENT = '#EAB308';
const GOLD_SOFT = '#E8D5A7';

interface BrandSplashScreenProps {
  ready: boolean;
  onFinish: () => void;
}

/**
 * Luxury Gift Solution animated welcome & startup splash screen.
 * Displays the GS emblem with soft golden glow, curved satin gold ribbons,
 * navy-and-gold gift boxes, rotating golden loader, and smoothly fades
 * into the active app once startup hydration completes.
 */
export function BrandSplashScreen({ ready, onFinish }: BrandSplashScreenProps) {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 720;
  const isCompact = height < 680;

  const containerFade = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0.82)).current;
  const logoScale = useRef(new Animated.Value(0.95)).current;
  const textFade = useRef(new Animated.Value(0.92)).current;
  const textLift = useRef(new Animated.Value(5)).current;
  const glowPulse = useRef(new Animated.Value(0.35)).current;
  const shimmerProgress = useRef(new Animated.Value(0)).current;
  const floatLoop = useRef(new Animated.Value(0)).current;
  const spinLoop = useRef(new Animated.Value(0)).current;
  const dismissedRef = useRef(false);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(logoScale, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.back(1.15)),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(textFade, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(textLift, {
        toValue: 0,
        duration: 340,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();

    const glowAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(glowPulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(glowPulse, {
          toValue: 0.25,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );

    const shimmerAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerProgress, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.delay(850),
      ]),
    );

    const floatAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(floatLoop, {
          toValue: 1,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(floatLoop, {
          toValue: 0,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );

    const spinAnim = Animated.loop(
      Animated.timing(spinLoop, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    );

    glowAnim.start();
    shimmerAnim.start();
    floatAnim.start();
    spinAnim.start();

    const webSoftGlowStyle =
    Platform.OS === 'web'
      ? ({
          background:
            'radial-gradient(circle, rgba(246, 211, 101, 0.32) 0%, rgba(234, 179, 8, 0.14) 48%, rgba(0, 19, 41, 0) 74%)',
        } as object)
      : undefined;

  return () => {
      glowAnim.stop();
      shimmerAnim.stop();
      floatAnim.stop();
      spinAnim.stop();
    };
  }, [floatLoop, glowPulse, logoOpacity, logoScale, shimmerProgress, spinLoop, textFade, textLift]);

  useEffect(() => {
    if (!ready || dismissedRef.current) return;
    dismissedRef.current = true;
    Animated.timing(containerFade, {
      toValue: 0,
      duration: 300,
      easing: Easing.out(Easing.quad),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => {
      onFinish();
    });
  }, [containerFade, onFinish, ready]);

  const glowScale = glowPulse.interpolate({
    inputRange: [0.25, 1],
    outputRange: [0.97, 1.07],
  });
  const glowOpacity = glowPulse.interpolate({
    inputRange: [0.25, 1],
    outputRange: [0.68, 0.96],
  });
  const shimmerTranslateX = shimmerProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-130, 150],
  });
  const shimmerOpacity = shimmerProgress.interpolate({
    inputRange: [0, 0.25, 0.75, 1],
    outputRange: [0, 0.36, 0.3, 0],
  });
  const boxesFloatY = floatLoop.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -5],
  });
  const ribbonFloatY = floatLoop.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 3],
  });
  const spinnerRotate = spinLoop.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const stageWidth = Math.min(width, 500);
  const topHeight = Math.min(Math.round(stageWidth * 0.44), isCompact ? 155 : 210);
  const bottomWidth = isWide ? Math.min(width, 520) : width;
  const bottomHeight = Math.min(Math.round(bottomWidth * 0.62), isCompact ? 195 : 270);
  const logoSize = isWide ? 112 : isCompact ? 92 : 104;

  const wideSideFadeWeb =
    Platform.OS === 'web' && isWide
      ? ({
          maskImage:
            'linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)',
        } as object)
      : undefined;

  const webSoftGlowStyle =
    Platform.OS === 'web'
      ? ({
          background:
            'radial-gradient(circle, rgba(246, 211, 101, 0.32) 0%, rgba(234, 179, 8, 0.14) 48%, rgba(0, 19, 41, 0) 74%)',
        } as object)
      : undefined;

  return (
    <Animated.View
      pointerEvents="auto"
      style={[styles.overlay, { opacity: containerFade }]}
      accessibilityLabel="Gift Solution loading"
    >
      {/* Top golden curved satin ribbon */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.topRibbonWrap,
          { height: topHeight, transform: [{ translateY: ribbonFloatY }] },
          wideSideFadeWeb,
        ]}
      >
        <Image
          source={TOP_RIBBON_ART}
          style={styles.topRibbonImage}
          resizeMode={isWide ? 'contain' : 'cover'}
          accessibilityIgnoresInvertColors
        />
      </Animated.View>

      {/* Bottom navy & gold gift boxes sitting on sweeping golden ribbon */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.bottomArtWrap,
          {
            height: bottomHeight,
            width: bottomWidth,
            transform: [{ translateY: boxesFloatY }],
          },
          wideSideFadeWeb,
        ]}
      >
        <Image
          source={BOTTOM_GIFTS_ART}
          style={styles.bottomArtImage}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      </Animated.View>

      {/* Center brand stage */}
      <SafeAreaView style={styles.safeCenter} edges={['top', 'bottom']}>
        <View style={[styles.centerContent, { paddingBottom: Math.round(bottomHeight * 0.44) }]}>
          <Animated.View
            style={[
              styles.logoStage,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}
          >
            {/* Soft metallic golden glow */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.outerGlow,
                {
                  width: logoSize + 104,
                  height: logoSize + 104,
                  borderRadius: (logoSize + 104) / 2,
                  opacity: glowOpacity,
                  transform: [{ scale: glowScale }],
                },
                webSoftGlowStyle,
              ]}
            />
            {Platform.OS !== 'web' ? (
              <View
                pointerEvents="none"
                style={[
                  styles.innerGlow,
                  {
                    width: logoSize + 44,
                    height: logoSize + 44,
                    borderRadius: (logoSize + 44) / 2,
                  },
                ]}
              />
            ) : null}

            <View
              style={[
                styles.logoBox,
                {
                  width: logoSize,
                  height: logoSize,
                  borderRadius: Math.round(logoSize * 0.24),
                },
              ]}
            >
              <Image
                source={GS_BRAND_LOGO}
                style={styles.logoImage}
                resizeMode="contain"
                accessibilityLabel="Gift Solution Logo"
              />
              {/* Subtle metallic golden shimmer sweep */}
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.shimmerBand,
                  {
                    opacity: shimmerOpacity,
                    transform: [{ translateX: shimmerTranslateX }, { rotate: '22deg' }],
                  },
                ]}
              />
            </View>
          </Animated.View>

          <Animated.View
            style={[
              styles.textGroup,
              {
                opacity: textFade,
                transform: [{ translateY: textLift }],
              },
            ]}
          >
            <Text style={[styles.brandTitle, isWide && styles.brandTitleWide]}>
              Gift Solution
            </Text>

            <View style={styles.sloganRow}>
              <View style={styles.sloganLine} />
              <Text style={styles.sloganText}>Gift for Every Occasion</Text>
              <View style={styles.sloganLine} />
            </View>
          </Animated.View>

          {/* Golden circular loading indicator + Loading... */}
          <Animated.View style={[styles.loaderGroup, { opacity: textFade }]}>
            <View style={styles.spinnerTrack}>
              <Animated.View
                style={[styles.spinnerArc, { transform: [{ rotate: spinnerRotate }] }]}
              />
            </View>
            <Text style={styles.loadingLabel}>Loading...</Text>
          </Animated.View>
        </View>
      </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: SPLASH_BG,
    zIndex: 999,
    overflow: 'hidden',
  },
  topRibbonWrap: {
    position: 'absolute',
    top: -2,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 640,
    alignItems: 'center',
    zIndex: 1,
  },
  topRibbonImage: {
    width: '100%',
    height: '100%',
  },
  bottomArtWrap: {
    position: 'absolute',
    bottom: -2,
    alignSelf: 'center',
    zIndex: 2,
    overflow: 'hidden',
  },
  bottomArtImage: {
    width: '100%',
    height: '100%',
  },
  safeCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    zIndex: 4,
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    maxWidth: 440,
  },
  logoStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  outerGlow: {
    position: 'absolute',
    backgroundColor: 'rgba(234, 179, 8, 0.09)',
  },
  innerGlow: {
    position: 'absolute',
    backgroundColor: 'rgba(246, 211, 101, 0.14)',
  },
  logoBox: {
    overflow: 'hidden',
    backgroundColor: '#04122B',
    borderWidth: 1.4,
    borderColor: 'rgba(246, 211, 101, 0.52)',
    shadowColor: GOLD_ACCENT,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  shimmerBand: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    width: 34,
    backgroundColor: 'rgba(255, 245, 205, 0.46)',
  },
  textGroup: {
    alignItems: 'center',
  },
  brandTitle: {
    color: GOLD_PRIMARY,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '800',
    letterSpacing: 0.4,
    textAlign: 'center',
    fontFamily: Platform.select({
      ios: 'Georgia',
      android: 'serif',
      web: 'Georgia, "Times New Roman", serif',
    }),
    textShadowColor: 'rgba(234, 179, 8, 0.38)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 12,
  },
  brandTitleWide: {
    fontSize: 39,
    lineHeight: 46,
  },
  sloganRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 7,
  },
  sloganLine: {
    width: 24,
    height: 1,
    backgroundColor: 'rgba(246, 211, 101, 0.58)',
  },
  sloganText: {
    color: GOLD_SOFT,
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: 0.55,
  },
  loaderGroup: {
    alignItems: 'center',
    marginTop: 26,
    gap: 9,
  },
  spinnerTrack: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2.5,
    borderColor: 'rgba(246, 211, 101, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinnerArc: {
    position: 'absolute',
    top: -2.5,
    left: -2.5,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2.5,
    borderTopColor: GOLD_PRIMARY,
    borderRightColor: GOLD_ACCENT,
    borderBottomColor: 'rgba(234, 179, 8, 0.1)',
    borderLeftColor: 'transparent',
  },
  loadingLabel: {
    color: GOLD_SOFT,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
});
