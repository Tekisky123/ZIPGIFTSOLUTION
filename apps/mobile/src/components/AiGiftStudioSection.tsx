import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';
import { AiComboBuilderSection } from './AiComboBuilderSection';
import { AiGiftFinderSection } from './AiGiftFinderSection';

interface AiGiftStudioSectionProps {
  onOpenProduct: (slug: string) => void;
  onOpenCart: () => void;
}

export function AiGiftStudioSection({
  onOpenProduct,
  onOpenCart,
}: AiGiftStudioSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeTool, setActiveTool] = useState<'finder' | 'combo'>('finder');

  const sparklePulse = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparklePulse, {
          toValue: 1.07,
          duration: 1250,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(sparklePulse, {
          toValue: 0.9,
          duration: 1250,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sparklePulse]);

  return (
    <View style={styles.container}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => setExpanded((p) => !p)}
        style={styles.headerBanner}
      >
        <Animated.View style={[styles.sparkleBox, { transform: [{ scale: sparklePulse }] }]}>
          <Ionicons name="sparkles" size={18} color={COLORS.navy950} />
        </Animated.View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.eyebrow}>AI GIFT STUDIO · LIVE IN-STOCK MATCHING</Text>
          <Text style={styles.title}>Find a Gift or Build a Hamper ✨</Text>
          {!expanded ? (
            <Text style={styles.collapsedSub} numberOfLines={1}>
              Get 5 best gift picks or auto-curate a budget hamper
            </Text>
          ) : null}
        </View>
        <View style={[styles.togglePill, expanded ? styles.togglePillClose : styles.togglePillOpen]}>
          <Text
            style={[
              styles.togglePillText,
              expanded ? styles.togglePillTextClose : styles.togglePillTextOpen,
            ]}
          >
            {expanded ? 'Close ✕' : 'Open AI ▾'}
          </Text>
        </View>
      </TouchableOpacity>

      {expanded ? (
        <View style={styles.body}>
          <View style={styles.toolTabs}>
            <TouchableOpacity
              onPress={() => setActiveTool('finder')}
              style={[styles.toolTab, activeTool === 'finder' && styles.toolTabActive]}
            >
              <Ionicons
                name="sparkles-outline"
                size={14}
                color={activeTool === 'finder' ? COLORS.gold400 : COLORS.navy900}
              />
              <Text
                style={[styles.toolTabText, activeTool === 'finder' && styles.toolTabTextActive]}
              >
                Find 1 Gift
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setActiveTool('combo')}
              style={[styles.toolTab, activeTool === 'combo' && styles.toolTabActive]}
            >
              <Ionicons
                name="cube-outline"
                size={14}
                color={activeTool === 'combo' ? COLORS.gold400 : COLORS.navy900}
              />
              <Text
                style={[styles.toolTabText, activeTool === 'combo' && styles.toolTabTextActive]}
              >
                Build Hamper
              </Text>
            </TouchableOpacity>
          </View>

          {activeTool === 'finder' ? (
            <AiGiftFinderSection
              embedded
              onOpenProduct={onOpenProduct}
              onOpenCart={onOpenCart}
            />
          ) : (
            <AiComboBuilderSection
              embedded
              onOpenProduct={onOpenProduct}
              onOpenCart={onOpenCart}
            />
          )}

          <TouchableOpacity onPress={() => setExpanded(false)} style={styles.bottomCollapseBtn}>
            <Ionicons name="chevron-up" size={15} color={COLORS.navy900} />
            <Text style={styles.bottomCollapseText}>Minimize AI Gift Studio</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 18,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.gold500,
    shadowColor: COLORS.navy950,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  headerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  sparkleBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    color: COLORS.gold400,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  title: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '900',
    marginTop: 1,
  },
  collapsedSub: {
    color: COLORS.navy100,
    fontSize: 11,
    marginTop: 2,
  },
  togglePill: {
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
    flexShrink: 0,
  },
  togglePillOpen: { backgroundColor: COLORS.gold500 },
  togglePillClose: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  togglePillText: { fontSize: 11, fontWeight: '900' },
  togglePillTextOpen: { color: COLORS.navy950 },
  togglePillTextClose: { color: COLORS.white },
  body: {
    padding: 14,
    gap: 12,
  },
  toolTabs: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.cream,
    padding: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  toolTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9,
  },
  toolTabActive: {
    backgroundColor: COLORS.navy900,
  },
  toolTabText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.navy900,
  },
  toolTabTextActive: {
    color: COLORS.gold400,
  },
  bottomCollapseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.slate100,
    borderRadius: 10,
    paddingVertical: 9,
  },
  bottomCollapseText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.navy900,
  },
});
