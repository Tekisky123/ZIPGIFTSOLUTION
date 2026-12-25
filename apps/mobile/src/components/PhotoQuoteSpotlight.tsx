import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { DELIVERED_SAMPLE_IMAGES } from '../lib/banners';
import { useMobileCartStore } from '../stores/cart-store';
import { COLORS } from '../theme/colors';

const SPOTLIGHT_SEEN_KEY = 'gso_photo_quote_spotlight_v1';
const USE_NATIVE = Platform.OS !== 'web';

const QUICK_STEPS = [
  {
    icon: 'logo-instagram' as const,
    title: '1. Save Any Photo or Reel',
    sub: 'Screenshot a hamper, resin gift, or surprise idea you liked',
  },
  {
    icon: 'cloud-upload-outline' as const,
    title: '2. Upload in 10 Seconds',
    sub: 'Share image or Reel link with your target budget',
  },
  {
    icon: 'logo-whatsapp' as const,
    title: '3. Free Studio Quote',
    sub: 'Our designers match it & send an exact estimate fast',
  },
] as const;

export function PhotoQuoteSpotlight({ onOpenQuote }: { onOpenQuote: () => void }) {
  const { width } = useWindowDimensions();
  const isCompact = width < 420;
  const spinModalOpen = useMobileCartStore((s) => s.spinModalOpen);

  const [popupOpen, setPopupOpen] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const cardScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.35,
          duration: 950,
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 950,
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    AsyncStorage.getItem(SPOTLIGHT_SEEN_KEY)
      .then((seen) => {
        if (!mounted || seen) return;
        timer = setTimeout(() => {
          if (!mounted || useMobileCartStore.getState().spinModalOpen) return;
          setPopupOpen(true);
          void AsyncStorage.setItem(SPOTLIGHT_SEEN_KEY, '1');
        }, 1600);
      })
      .catch(() => undefined);

    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (spinModalOpen && popupOpen) {
      setPopupOpen(false);
    }
  }, [spinModalOpen, popupOpen]);

  function handleDismissPopup() {
    setPopupOpen(false);
    void AsyncStorage.setItem(SPOTLIGHT_SEEN_KEY, '1');
  }

  function handleOpenQuoteFromPopup() {
    setPopupOpen(false);
    void AsyncStorage.setItem(SPOTLIGHT_SEEN_KEY, '1');
    onOpenQuote();
  }

  function animateCardPress(toValue: number) {
    Animated.spring(cardScale, {
      toValue,
      useNativeDriver: USE_NATIVE,
      friction: 7,
      tension: 120,
    }).start();
  }

  return (
    <>
      <Animated.View style={[styles.spotlightOuter, { transform: [{ scale: cardScale }] }]}>
        <Pressable
          onPress={onOpenQuote}
          onPressIn={() => animateCardPress(0.985)}
          onPressOut={() => animateCardPress(1)}
          accessibilityRole="button"
          accessibilityLabel="Photo Quotes - Share Any Gift Photo or Instagram Reel"
          style={styles.spotlightCard}
        >
          <View style={styles.topAccentRibbon} />

          <View style={styles.spotlightRow}>
            <View style={styles.spotlightContent}>
              <View style={styles.eyebrowRow}>
                <View style={styles.liveTag}>
                  <Animated.View
                    style={[styles.liveDot, { transform: [{ scale: pulseAnim }] }]}
                  />
                  <Text style={styles.liveTagText}>POPULAR · FREE QUOTE</Text>
                </View>
                <Text style={styles.eyebrowSub}>CUSTOM STUDIO</Text>
              </View>

              <Text style={styles.spotlightTitle}>
                Share Any Gift Photo or Instagram Reel
              </Text>
              <Text style={styles.spotlightDesc}>
                Upload a screenshot or video of any hamper you love — our Nanded designers craft it
                to match &amp; send a free estimate on WhatsApp.
              </Text>

              <View style={styles.actionRow}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={onOpenQuote}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="camera" size={14} color={COLORS.navy950} />
                  <Text style={styles.primaryBtnText}>Upload Photo &amp; Get Quote →</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setPopupOpen(true)}
                  style={styles.previewBtn}
                >
                  <Ionicons name="sparkles-outline" size={13} color={COLORS.gold400} />
                  <Text style={styles.previewBtnText}>How It Works</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => setPopupOpen(true)}
              style={[styles.sampleBox, isCompact && styles.sampleBoxCompact]}
              accessibilityLabel="Preview Photo Quote sample"
            >
              <Image
                source={DELIVERED_SAMPLE_IMAGES.resinArt}
                style={styles.sampleImg}
                resizeMode="cover"
              />
              <View style={styles.sampleOverlayPill}>
                <Ionicons name="expand-outline" size={10} color={COLORS.navy950} />
                <Text style={styles.sampleOverlayText}>Sample</Text>
              </View>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Animated.View>

      <Modal
        visible={popupOpen}
        transparent
        animationType="fade"
        onRequestClose={handleDismissPopup}
      >
        <Pressable style={styles.modalBackdrop} onPress={handleDismissPopup}>
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            <View style={styles.modalHero}>
              <Image
                source={DELIVERED_SAMPLE_IMAGES.resinArt}
                style={styles.modalHeroImg}
                resizeMode="cover"
              />
              <View style={styles.modalHeroScrim} />
              <TouchableOpacity
                onPress={handleDismissPopup}
                style={styles.modalCloseBtn}
                accessibilityLabel="Close Photo Quote spotlight"
              >
                <Ionicons name="close" size={18} color={COLORS.white} />
              </TouchableOpacity>
              <View style={styles.modalHeroContent}>
                <View style={styles.modalBadge}>
                  <Ionicons name="camera" size={11} color={COLORS.navy950} />
                  <Text style={styles.modalBadgeText}>PHOTO QUOTES · FREE ESTIMATE</Text>
                </View>
                <Text style={styles.modalHeroTitle}>
                  Seen a Gift Idea Online? We&apos;ll Craft It!
                </Text>
              </View>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.stepsList}>
                {QUICK_STEPS.map((step) => (
                  <View key={step.title} style={styles.stepRow}>
                    <View style={styles.stepIconBox}>
                      <Ionicons name={step.icon} size={17} color={COLORS.navy900} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.stepTitle}>{step.title}</Text>
                      <Text style={styles.stepSub}>{step.sub}</Text>
                    </View>
                  </View>
                ))}
              </View>

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={handleOpenQuoteFromPopup}
                style={styles.modalPrimaryBtn}
              >
                <Ionicons name="camera" size={16} color={COLORS.navy950} />
                <Text style={styles.modalPrimaryText}>Upload Photo &amp; Get Quote →</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.7}
                onPress={handleDismissPopup}
                style={styles.modalDismissBtn}
              >
                <Text style={styles.modalDismissText}>Maybe Later</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  spotlightOuter: {
    borderRadius: 18,
    shadowColor: COLORS.navy950,
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  spotlightCard: {
    backgroundColor: COLORS.navy900,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: COLORS.gold500,
    padding: 14,
    paddingTop: 15,
    overflow: 'hidden',
    position: 'relative',
  },
  topAccentRibbon: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3.5,
    backgroundColor: COLORS.gold400,
  },
  spotlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  spotlightContent: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.gold400,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.rose700,
  },
  liveTagText: {
    color: COLORS.navy950,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.35,
  },
  eyebrowSub: {
    color: COLORS.gold400,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  spotlightTitle: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '900',
    lineHeight: 21,
  },
  spotlightDesc: {
    color: COLORS.navy100,
    fontSize: 11.5,
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 5,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.gold400,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  primaryBtnText: {
    color: COLORS.navy950,
    fontSize: 11.5,
    fontWeight: '900',
  },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.navy800,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.5)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7.5,
  },
  previewBtnText: {
    color: COLORS.gold400,
    fontSize: 11,
    fontWeight: '800',
  },
  sampleBox: {
    width: 112,
    height: 112,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: COLORS.gold400,
    backgroundColor: COLORS.navy950,
    position: 'relative',
    flexShrink: 0,
  },
  sampleBoxCompact: {
    width: 84,
    height: 98,
    borderRadius: 12,
  },
  sampleImg: {
    width: '100%',
    height: '100%',
  },
  sampleOverlayPill: {
    position: 'absolute',
    left: 5,
    right: 5,
    bottom: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    backgroundColor: 'rgba(250, 204, 21, 0.94)',
    borderRadius: 999,
    paddingVertical: 2.5,
  },
  sampleOverlayText: {
    color: COLORS.navy950,
    fontSize: 9.5,
    fontWeight: '900',
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 39, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 410,
    backgroundColor: COLORS.white,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: COLORS.gold500,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  modalHero: {
    height: 158,
    backgroundColor: COLORS.navy950,
    position: 'relative',
    justifyContent: 'flex-end',
    padding: 14,
  },
  modalHeroImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  modalHeroScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(7, 19, 39, 0.62)',
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(7, 19, 39, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  modalHeroContent: {
    gap: 6,
  },
  modalBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.gold400,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
  },
  modalBadgeText: {
    color: COLORS.navy950,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  modalHeroTitle: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 23,
  },
  modalBody: {
    padding: 16,
    gap: 12,
  },
  stepsList: {
    gap: 10,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.navy100,
  },
  stepIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.gold100,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepTitle: {
    color: COLORS.navy900,
    fontSize: 12.5,
    fontWeight: '800',
  },
  stepSub: {
    color: COLORS.slate500,
    fontSize: 11,
    marginTop: 1,
  },
  modalPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.gold400,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  modalPrimaryText: {
    color: COLORS.navy950,
    fontSize: 13,
    fontWeight: '900',
  },
  modalDismissBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  modalDismissText: {
    color: COLORS.slate500,
    fontSize: 12,
    fontWeight: '700',
  },
});
