import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  AnimatedPromoBannerScene,
  type PromoBannerSlide,
} from './AnimatedPromoBannerScene';
import { COLORS } from '../theme/colors';

interface AnimatedPromoCarouselProps {
  slides: readonly PromoBannerSlide[];
  isVisibleInViewport: boolean;
  onSelectTarget: (target: PromoBannerSlide['target']) => void;
  height?: number;
  autoplayIntervalMs?: number;
}

/**
 * Outer promotional carousel controller handling horizontal swipe paging,
 * slide transitions, autoplay/pause controls, and visibility/focus lifecycle gating.
 * Inner motion scenes are delegated to AnimatedPromoBannerScene.
 */
export function AnimatedPromoCarousel({
  slides,
  isVisibleInViewport,
  onSelectTarget,
  height = 216,
  autoplayIntervalMs = 6000,
}: AnimatedPromoCarouselProps) {
  const isScreenFocused = useIsFocused();
  const listRef = useRef<FlatList<PromoBannerSlide>>(null);
  const [carouselWidth, setCarouselWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setIsAppActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  const canPlay = isVisibleInViewport && isScreenFocused && isAppActive && !userPaused;

  const goToSlide = useCallback(
    (nextIdx: number) => {
      if (slides.length === 0) return;
      const normalized = ((nextIdx % slides.length) + slides.length) % slides.length;
      setActiveIndex(normalized);
      if (carouselWidth > 0) {
        listRef.current?.scrollToOffset({
          offset: normalized * carouselWidth,
          animated: true,
        });
      }
    },
    [carouselWidth, slides.length],
  );

  // Autoplay slide transitions — runs ONLY when visible, focused, app active, and unpaused
  useEffect(() => {
    if (!canPlay || slides.length <= 1 || carouselWidth <= 0) return;
    const timer = setInterval(() => {
      goToSlide(activeIndex + 1);
    }, autoplayIntervalMs);
    return () => clearInterval(timer);
  }, [canPlay, activeIndex, slides.length, carouselWidth, autoplayIntervalMs, goToSlide]);

  function handleScrollEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    if (carouselWidth <= 0) return;
    const offsetX = e.nativeEvent.contentOffset.x;
    const idx = Math.round(offsetX / carouselWidth);
    const clamped = Math.max(0, Math.min(slides.length - 1, idx));
    if (clamped !== activeIndex) {
      setActiveIndex(clamped);
    }
  }

  return (
    <View
      onLayout={(e) => {
        const w = Math.floor(e.nativeEvent.layout.width);
        if (w > 0 && w !== carouselWidth) {
          setCarouselWidth(w);
        }
      }}
      style={[styles.carouselFrame, { height }]}
    >
      {carouselWidth > 0 ? (
        <FlatList
          ref={listRef}
          data={slides as PromoBannerSlide[]}
          keyExtractor={(item) => item.id}
          horizontal
          pagingEnabled
          snapToInterval={carouselWidth}
          snapToAlignment="start"
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          bounces={false}
          getItemLayout={(_, index) => ({
            length: carouselWidth,
            offset: carouselWidth * index,
            index,
          })}
          onMomentumScrollEnd={handleScrollEnd}
          onScrollEndDrag={handleScrollEnd}
          scrollEventThrottle={16}
          renderItem={({ item, index }) => (
            <AnimatedPromoBannerScene
              slide={item}
              width={carouselWidth}
              height={height}
              isActive={index === activeIndex}
              isAnimating={canPlay && index === activeIndex}
              onPressCta={() => onSelectTarget(item.target)}
            />
          )}
        />
      ) : null}

      {/* Bottom Controls Overlay: Autoplay/Pause + Dots + Manual Arrows */}
      <View style={styles.controlsOverlay} pointerEvents="box-none">
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setUserPaused((p) => !p)}
          style={styles.playPausePill}
          accessibilityLabel={userPaused ? 'Play banner animation' : 'Pause banner animation'}
        >
          <Ionicons
            name={userPaused ? 'play' : 'pause'}
            size={11}
            color={COLORS.gold400}
          />
          <Text style={styles.playPauseText}>{userPaused ? 'Paused' : 'Live'}</Text>
        </TouchableOpacity>

        <View style={styles.dotsCenter}>
          {slides.map((s, idx) => (
            <TouchableOpacity
              key={s.id}
              onPress={() => goToSlide(idx)}
              style={[styles.dot, idx === activeIndex && styles.dotActive]}
              accessibilityLabel={`Go to banner ${idx + 1}`}
            />
          ))}
        </View>

        <View style={styles.arrowGroup}>
          <TouchableOpacity
            onPress={() => goToSlide(activeIndex - 1)}
            style={styles.arrowBtn}
            accessibilityLabel="Previous promo banner"
          >
            <Ionicons name="chevron-back" size={13} color={COLORS.white} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => goToSlide(activeIndex + 1)}
            style={styles.arrowBtn}
            accessibilityLabel="Next promo banner"
          >
            <Ionicons name="chevron-forward" size={13} color={COLORS.white} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  carouselFrame: {
    width: '100%',
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: COLORS.navy950,
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.45)',
    position: 'relative',
  },
  controlsOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  playPausePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(7, 19, 39, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.45)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  playPauseText: {
    color: COLORS.gold400,
    fontSize: 10,
    fontWeight: '800',
  },
  dotsCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(7, 19, 39, 0.6)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.38)',
  },
  dotActive: {
    width: 18,
    backgroundColor: COLORS.gold400,
  },
  arrowGroup: {
    flexDirection: 'row',
    gap: 5,
  },
  arrowBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(7, 19, 39, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
