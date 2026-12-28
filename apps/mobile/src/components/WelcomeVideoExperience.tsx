import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GS_BRAND_LOGO, HERO_BANNER_IMAGES } from '../lib/banners';
import { COLORS } from '../theme/colors';

const WELCOME_VIDEO_ASSET = require('../../assets/welcome-gifting.mp4');

const THUMB_SIZE = 52;
const TRACK_PADDING = 5;

interface WelcomeVideoExperienceProps {
  onStart: (initialMode?: 'login' | 'register') => void;
  onSkip: () => void;
}

/**
 * Full-screen cinematic welcome experience powered by `expo-video`
 * with seamless muted looping playback, static fallback imagery,
 * glassmorphism bottom panel, and interactive Swipe-to-Start control.
 */
export function WelcomeVideoExperience({ onStart, onSkip }: WelcomeVideoExperienceProps) {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 768;
  const isCompactHeight = height < 680;

  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [trackWidth, setTrackWidth] = useState(300);
  const completedRef = useRef(false);

  const videoFade = useRef(new Animated.Value(0)).current;
  const panelEntry = useRef(new Animated.Value(0)).current;
  const shimmerLoop = useRef(new Animated.Value(0)).current;
  const dragX = useRef(new Animated.Value(0)).current;
  const maxTravelRef = useRef(Math.max(120, trackWidth - THUMB_SIZE - TRACK_PADDING * 2));

  maxTravelRef.current = Math.max(120, trackWidth - THUMB_SIZE - TRACK_PADDING * 2);

  const player = useVideoPlayer(WELCOME_VIDEO_ASSET, (instance) => {
    instance.loop = true;
    instance.muted = true;
    instance.volume = 0;
    instance.play();
  });

  useEffect(() => {
    Animated.timing(panelEntry, {
      toValue: 1,
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerLoop, {
          toValue: 1,
          duration: 1350,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerLoop, {
          toValue: 0,
          duration: 1350,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [panelEntry, shimmerLoop]);

  useEffect(() => {
    const subscription = player.addListener('statusChange', ({ status }) => {
      if (status === 'error') {
        setVideoFailed(true);
      } else if (status === 'readyToPlay') {
        try {
          player.play();
        } catch {
          // Ignore autoplay restriction; static gifting backdrop remains visible cleanly.
        }
      }
    });
    return () => {
      subscription.remove();
    };
  }, [player]);

  function handleFirstFrame() {
    if (videoReady) return;
    setVideoReady(true);
    Animated.timing(videoFade, {
      toValue: 1,
      duration: 380,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }

  function completeSwipe(targetMode: 'login' | 'register' = 'login') {
    if (completedRef.current) return;
    completedRef.current = true;
    Animated.timing(dragX, {
      toValue: maxTravelRef.current,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      onStart(targetMode);
    });
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !completedRef.current,
      onMoveShouldSetPanResponder: (_, g) => !completedRef.current && Math.abs(g.dx) > 3,
      onPanResponderGrant: () => {
        dragX.stopAnimation();
      },
      onPanResponderMove: (_, gestureState) => {
        if (completedRef.current) return;
        const clamped = Math.max(0, Math.min(gestureState.dx, maxTravelRef.current));
        dragX.setValue(clamped);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (completedRef.current) return;
        const maxTravel = maxTravelRef.current;
        const isTap = Math.abs(gestureState.dx) < 6 && Math.abs(gestureState.dy) < 6;
        if (isTap || gestureState.dx >= maxTravel * 0.6) {
          completeSwipe('login');
          return;
        }
        Animated.spring(dragX, {
          toValue: 0,
          bounciness: 6,
          speed: 14,
          useNativeDriver: false,
        }).start();
      },
      onPanResponderTerminate: () => {
        if (completedRef.current) return;
        Animated.spring(dragX, {
          toValue: 0,
          useNativeDriver: false,
        }).start();
      },
    }),
  ).current;

  const currentMax = Math.max(120, trackWidth - THUMB_SIZE - TRACK_PADDING * 2);
  const progressFillWidth = dragX.interpolate({
    inputRange: [0, currentMax],
    outputRange: [THUMB_SIZE + TRACK_PADDING * 2, trackWidth],
    extrapolate: 'clamp',
  });
  const labelOpacity = dragX.interpolate({
    inputRange: [0, currentMax * 0.45],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const chevronShift = shimmerLoop.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 6],
  });
  const panelTranslateY = panelEntry.interpolate({
    inputRange: [0, 1],
    outputRange: [26, 0],
  });

  const webGlassStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(22px) saturate(145%)',
          WebkitBackdropFilter: 'blur(22px) saturate(145%)',
          boxShadow: '0 22px 48px rgba(3, 10, 24, 0.55)',
        } as object)
      : undefined;

  const webGradientScrimStyle =
    Platform.OS === 'web'
      ? ({
          backgroundImage:
            'linear-gradient(180deg, rgba(4, 12, 28, 0.52) 0%, rgba(4, 12, 28, 0.08) 18%, rgba(4, 12, 28, 0) 34%, rgba(4, 12, 28, 0) 56%, rgba(4, 12, 28, 0.66) 100%)',
        } as object)
      : undefined;

  return (
    <View style={styles.root}>
      {/* Static luxury gifting backdrop (renders instantaneously & acts as error fallback) */}
      <Image
        source={HERO_BANNER_IMAGES.surpriseGifts}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />

      {/* Muted seamless looping expo-video layer */}
      {!videoFailed ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: Platform.OS === 'web' ? 1 : videoFade }]}
        >
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            nativeControls={false}
            allowsPictureInPicture={false}
            playsInline
            onFirstFrameRender={handleFirstFrame}
          />
        </Animated.View>
      ) : null}

      {/* Smooth seamless gradient scrim (no overlapping horizontal bands) */}
      {Platform.OS === 'web' ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, webGradientScrimStyle]} />
      ) : (
        <>
          <View pointerEvents="none" style={styles.topScrimNative} />
          <View pointerEvents="none" style={styles.bottomScrimNative} />
        </>
      )}

      <SafeAreaView style={styles.safeOverlay} edges={['top', 'bottom']}>
        {/* Top brand lockup & Skip button */}
        <View style={[styles.topBar, isWide && styles.topBarWide]}>
          <View style={styles.brandLockup}>
            <View style={styles.logoFrame}>
              <Image
                source={GS_BRAND_LOGO}
                style={styles.logoImg}
                resizeMode="contain"
                accessibilityLabel="Gift Solution Logo"
              />
            </View>
            <View style={styles.brandTextWrap}>
              <Text style={styles.brandName}>GIFT SOLUTION</Text>
              <Text style={styles.brandSlogan}>Gift for every occasion.</Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onSkip}
            accessibilityRole="button"
            accessibilityLabel="Skip welcome and continue to store"
            style={styles.skipBtn}
          >
            <Text style={styles.skipBtnText}>Skip</Text>
            <Ionicons name="chevron-forward" size={14} color={COLORS.gold400} />
          </TouchableOpacity>
        </View>

        {/* Ambient centerpiece luxury ribbon highlight */}
        <View style={styles.centerSpacer}>
          {height >= 580 ? (
            <View style={styles.ambientTag}>
              <Ionicons name="gift" size={13} color={COLORS.gold400} />
              <Text style={styles.ambientTagText}>HAMPERS · KEEPSAKES · VENUE DECOR</Text>
            </View>
          ) : null}
        </View>

        {/* Bottom Glassmorphism Panel */}
        <Animated.View
          style={[
            styles.glassWrapper,
            isWide && styles.glassWrapperWide,
            { opacity: panelEntry, transform: [{ translateY: panelTranslateY }] },
          ]}
        >
          <View style={[styles.glassPanel, isCompactHeight && styles.glassPanelCompact, webGlassStyle]}>
            <View pointerEvents="none" style={styles.glassTopHighlight} />

            <View style={styles.badgeRow}>
              <View style={styles.goldDot} />
              <Text style={styles.badgeText}>CURATED LUXURY GIFTING</Text>
            </View>

            <Text style={[styles.headline, isWide && styles.headlineWide]}>
              Find the Gift They&apos;ll Never Forget.
            </Text>

            <Text style={styles.subheadline}>
              Handcrafted hampers, bespoke celebration boxes &amp; joyful doorstep surprises tailored
              to every moment.
            </Text>

            {/* Interactive Swipe-to-Start track */}
            <View
              onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                if (w > 120) setTrackWidth(w);
              }}
              {...panResponder.panHandlers}
              style={styles.swipeTrack}
              accessibilityRole="button"
              accessibilityLabel="Swipe or tap to start signing in"
              accessibilityHint="Drag the golden button right or tap to open Sign In and Registration"
            >
              <Animated.View
                pointerEvents="none"
                style={[styles.swipeProgressFill, { width: progressFillWidth }]}
              />

              <Animated.View pointerEvents="none" style={[styles.swipeLabelRow, { opacity: labelOpacity }]}>
                <Text style={styles.swipeLabel}>Swipe to Start</Text>
                <Animated.View style={[styles.chevronsWrap, { transform: [{ translateX: chevronShift }] }]}>
                  <Ionicons name="chevron-forward" size={14} color="rgba(250, 204, 21, 0.55)" />
                  <Ionicons name="chevron-forward" size={14} color="rgba(250, 204, 21, 0.85)" />
                  <Ionicons name="chevron-forward" size={14} color={COLORS.gold400} />
                </Animated.View>
              </Animated.View>

              <Animated.View
                pointerEvents="none"
                style={[styles.swipeThumb, { transform: [{ translateX: dragX }] }]}
              >
                <Ionicons name="arrow-forward" size={22} color={COLORS.navy950} />
              </Animated.View>
            </View>

            {/* Secondary direct sign-in / create-account links */}
            <View style={styles.footerLinksRow}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => onStart('login')}
                style={styles.footerTextBtn}
              >
                <Text style={styles.footerMuted}>Already have an account?</Text>
                <Text style={styles.footerGold}>Sign In</Text>
              </TouchableOpacity>
              <View style={styles.footerDot} />
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => onStart('register')}
                style={styles.footerTextBtn}
              >
                <Text style={styles.footerGold}>Create Account</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#041024',
    position: 'relative',
    overflow: 'hidden',
  },
  topScrimNative: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 112,
    backgroundColor: 'rgba(4, 14, 34, 0.34)',
  },
  bottomScrimNative: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 250,
    backgroundColor: 'rgba(4, 14, 34, 0.44)',
  },
  safeOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 18,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
  },
  topBarWide: {
    paddingTop: 8,
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  logoFrame: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(10, 26, 54, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.48)',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandTextWrap: {
    flexShrink: 1,
  },
  brandName: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  brandSlogan: {
    color: COLORS.gold400,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 26, 54, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.42)',
  },
  skipBtnText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  centerSpacer: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 14,
  },
  ambientTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(6, 17, 36, 0.54)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  ambientTagText: {
    color: 'rgba(248, 250, 252, 0.88)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  glassWrapper: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  glassWrapperWide: {
    maxWidth: 500,
  },
  glassPanel: {
    borderRadius: 26,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
    backgroundColor: 'rgba(7, 19, 39, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.34)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.42,
    shadowRadius: 24,
    elevation: 12,
  },
  glassPanelCompact: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 14,
    borderRadius: 22,
  },
  glassTopHighlight: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 8,
  },
  goldDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.gold400,
  },
  badgeText: {
    color: COLORS.gold400,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  headline: {
    color: COLORS.white,
    fontSize: 27,
    lineHeight: 33,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  headlineWide: {
    fontSize: 31,
    lineHeight: 37,
  },
  subheadline: {
    color: 'rgba(226, 232, 240, 0.88)',
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 18,
  },
  swipeTrack: {
    height: THUMB_SIZE + TRACK_PADDING * 2,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 39, 77, 0.86)',
    borderWidth: 1.2,
    borderColor: 'rgba(250, 204, 21, 0.48)',
    padding: TRACK_PADDING,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer', userSelect: 'none' } as object) : undefined),
  },
  swipeProgressFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 999,
    backgroundColor: 'rgba(234, 179, 8, 0.24)',
  },
  swipeLabelRow: {
    position: 'absolute',
    left: THUMB_SIZE + 14,
    right: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  swipeLabel: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  chevronsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: -2,
  },
  swipeThumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 999,
    backgroundColor: COLORS.gold400,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.gold400,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 5,
    ...(Platform.OS === 'web' ? ({ cursor: 'grab' } as object) : undefined),
  },
  footerLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  footerTextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
  },
  footerMuted: {
    color: 'rgba(203, 213, 225, 0.84)',
    fontSize: 12.5,
    fontWeight: '600',
  },
  footerGold: {
    color: COLORS.gold400,
    fontSize: 12.5,
    fontWeight: '800',
  },
  footerDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(250, 204, 21, 0.45)',
  },
});
