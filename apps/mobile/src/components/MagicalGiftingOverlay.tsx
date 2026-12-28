import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';

type ParticleKind = 'glow' | 'confetti' | 'gift' | 'sparkle';

interface CanvasParticle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  rot: number;
  vRot: number;
  color: string;
}

const GOLD_PALETTE = ['#FACC15', '#FDE047', '#EAB308', '#FFFBEB', '#F59E0B'] as const;
const CONFETTI_PALETTE = ['#FACC15', '#FDE68A', '#93C5FD', '#FFFFFF', '#EAB308'] as const;

function createParticle(width: number, height: number, scatterY: boolean): CanvasParticle {
  const roll = Math.random();
  let kind: ParticleKind = 'glow';
  if (roll > 0.90) kind = 'gift';
  else if (roll > 0.72) kind = 'sparkle';
  else if (roll > 0.46) kind = 'confetti';

  const y = scatterY ? Math.random() * height : -18 - Math.random() * 24;
  const x = Math.random() * width;

  if (kind === 'gift') {
    return {
      kind,
      x,
      y,
      vx: (Math.random() - 0.5) * 0.28,
      vy: 0.42 + Math.random() * 0.35,
      size: 11 + Math.random() * 4,
      alpha: 0.45 + Math.random() * 0.28,
      phase: Math.random() * Math.PI * 2,
      rot: (Math.random() - 0.5) * 0.45,
      vRot: (Math.random() - 0.5) * 0.008,
      color: GOLD_PALETTE[Math.floor(Math.random() * 3)]!,
    };
  }

  if (kind === 'sparkle') {
    return {
      kind,
      x,
      y,
      vx: (Math.random() - 0.5) * 0.14,
      vy: 0.18 + Math.random() * 0.22,
      size: 5 + Math.random() * 5,
      alpha: 0.3 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      rot: 0,
      vRot: 0.012,
      color: Math.random() > 0.3 ? '#FDE047' : '#FFFFFF',
    };
  }

  if (kind === 'confetti') {
    return {
      kind,
      x,
      y,
      vx: (Math.random() - 0.5) * 0.35,
      vy: 0.52 + Math.random() * 0.42,
      size: 4 + Math.random() * 3.5,
      alpha: 0.38 + Math.random() * 0.32,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI,
      vRot: (Math.random() - 0.5) * 0.045,
      color: CONFETTI_PALETTE[Math.floor(Math.random() * CONFETTI_PALETTE.length)]!,
    };
  }

  return {
    kind: 'glow',
    x,
    y,
    vx: (Math.random() - 0.5) * 0.2,
    vy: 0.28 + Math.random() * 0.38,
    size: 2.2 + Math.random() * 3.4,
    alpha: 0.32 + Math.random() * 0.42,
    phase: Math.random() * Math.PI * 2,
    rot: 0,
    vRot: 0,
    color: GOLD_PALETTE[Math.floor(Math.random() * GOLD_PALETTE.length)]!,
  };
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const outerX = Math.cos(angle) * r;
    const outerY = Math.sin(angle) * r;
    const innerAngle = angle + Math.PI / 4;
    const innerX = Math.cos(innerAngle) * (r * 0.28);
    const innerY = Math.sin(innerAngle) * (r * 0.28);
    if (i === 0) ctx.moveTo(outerX, outerY);
    else ctx.lineTo(outerX, outerY);
    ctx.lineTo(innerX, innerY);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMiniGiftBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  color: string,
) {
  const half = size / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  // Subtle navy/gold gift body
  ctx.fillStyle = '#0A1A36';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.rect(-half * 0.86, -half * 0.45, size * 0.86, size * 0.78);
  ctx.fill();
  ctx.stroke();

  // Lid
  ctx.fillStyle = color;
  ctx.fillRect(-half, -half * 0.72, size, size * 0.28);

  // Vertical ribbon
  ctx.fillRect(-size * 0.09, -half * 0.72, size * 0.18, size * 1.05);

  // Bow loops
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(-size * 0.17, -half * 0.86, size * 0.16, size * 0.1, -0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(size * 0.17, -half * 0.86, size * 0.16, size * 0.1, 0.35, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function WebCanvasOverlay({ active }: { active: boolean }) {
  const containerRef = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof document === 'undefined') return;

    const host = containerRef.current as unknown as HTMLElement | null;
    if (!host || typeof host.appendChild !== 'function') return;

    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? 4 : 4;
    const mem =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4
        : 4;
    const isLowSpec = cores <= 2 || mem <= 2;

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.position = 'absolute';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    host.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }

    let width = host.clientWidth || 360;
    let height = host.clientHeight || 220;
    const dpr = Math.min(window.devicePixelRatio || 1, isLowSpec ? 1 : 2);

    const count = isLowSpec ? 10 : width >= 760 ? 26 : 16;
    const particles: CanvasParticle[] = [];

    function syncSize() {
      if (!host) return;
      width = Math.max(host.clientWidth, 1);
      height = Math.max(host.clientHeight, 1);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    syncSize();
    for (let i = 0; i < count; i++) {
      particles.push(createParticle(width, height, true));
    }

    let rafId = 0;
    let lastTime = performance.now();

    function tick(now: number) {
      if (!document.hidden) {
        const dt = Math.min(2.2, (now - lastTime) / 16.67);
        lastTime = now;
        ctx!.clearRect(0, 0, width, height);

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i]!;
          p.phase += 0.025 * dt;
          p.x += (p.vx + Math.sin(p.phase) * 0.18) * dt;
          p.y += p.vy * dt;
          p.rot += p.vRot * dt;

          if (p.y > height + 24) {
            particles[i] = createParticle(width, height, false);
            continue;
          }
          if (p.x < -20) p.x = width + 16;
          if (p.x > width + 20) p.x = -16;

          // Keep text area on the left slightly softer so hero copy remains effortlessly readable
          const textZoneAttenuation = p.x < width * 0.56 ? 0.62 : 1.0;

          if (p.kind === 'glow') {
            const twinkle = 0.7 + 0.3 * Math.sin(p.phase * 1.4);
            const alpha = p.alpha * twinkle * textZoneAttenuation;
            const grad = ctx!.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 2.4);
            grad.addColorStop(0, p.color);
            grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
            ctx!.globalAlpha = alpha;
            ctx!.fillStyle = grad;
            ctx!.beginPath();
            ctx!.arc(p.x, p.y, p.size * 2.4, 0, Math.PI * 2);
            ctx!.fill();
          } else if (p.kind === 'sparkle') {
            const twinkle = Math.max(0.08, Math.sin(p.phase * 1.9) * 0.5 + 0.5);
            ctx!.globalAlpha = p.alpha * twinkle * textZoneAttenuation;
            ctx!.fillStyle = p.color;
            drawFourPointStar(ctx!, p.x, p.y, p.size, p.rot);
          } else if (p.kind === 'confetti') {
            ctx!.save();
            ctx!.globalAlpha = p.alpha * textZoneAttenuation;
            ctx!.translate(p.x, p.y);
            ctx!.rotate(p.rot);
            ctx!.fillStyle = p.color;
            ctx!.fillRect(-p.size * 0.55, -p.size * 0.28, p.size * 1.1, p.size * 0.56);
            ctx!.restore();
          } else {
            ctx!.globalAlpha = p.alpha * textZoneAttenuation;
            drawMiniGiftBox(ctx!, p.x, p.y, p.size, p.rot, p.color);
          }
        }
        ctx!.globalAlpha = 1;
      } else {
        lastTime = now;
      }
      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);
    window.addEventListener('resize', syncSize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncSize);
      canvas.remove();
    };
  }, [active]);

  return <View ref={containerRef} pointerEvents="none" style={styles.overlayLayer} />;
}

const NATIVE_SPECS = [
  { leftPct: '14%', kind: 'glow' as const, duration: 6400, delay: 0, size: 6 },
  { leftPct: '32%', kind: 'sparkle' as const, duration: 5400, delay: 900, size: 11 },
  { leftPct: '52%', kind: 'gift' as const, duration: 7600, delay: 1400, size: 13 },
  { leftPct: '68%', kind: 'glow' as const, duration: 5800, delay: 500, size: 7 },
  { leftPct: '82%', kind: 'sparkle' as const, duration: 6200, delay: 1800, size: 12 },
  { leftPct: '91%', kind: 'gift' as const, duration: 7200, delay: 2500, size: 12 },
] as const;

function NativeFallingItem({
  spec,
  active,
}: {
  spec: (typeof NATIVE_SPECS)[number];
  active: boolean;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) return;
    progress.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(spec.delay),
        Animated.timing(progress, {
          toValue: 1,
          duration: spec.duration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, progress, spec.delay, spec.duration]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-16, 236],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.15, 0.8, 1],
    outputRange: [0, 0.72, 0.58, 0],
  });

  return (
    <Animated.View
      style={[
        styles.nativeParticle,
        { left: spec.leftPct, opacity, transform: [{ translateY }] },
      ]}
    >
      {spec.kind === 'gift' ? (
        <Ionicons name="gift" size={spec.size} color={COLORS.gold400} />
      ) : spec.kind === 'sparkle' ? (
        <Ionicons name="sparkles" size={spec.size} color={COLORS.gold100} />
      ) : (
        <View
          style={{
            width: spec.size,
            height: spec.size,
            borderRadius: spec.size / 2,
            backgroundColor: COLORS.gold400,
          }}
        />
      )}
    </Animated.View>
  );
}

/**
 * Isolated decorative floating celebration & gifting particles overlay
 * designed for the HomeScreen hero banner. Zero pointer interception; respects reduced-motion.
 */
export function MagicalGiftingOverlay({ isActive }: { isActive: boolean }) {
  const isFocused = useIsFocused();
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      })
      .catch(() => undefined);

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq.matches) setReduceMotion(true);
      const onChange = (e: MediaQueryListEvent) => setReduceMotion(e.matches);
      mq.addEventListener?.('change', onChange);
      return () => {
        mounted = false;
        mq.removeEventListener?.('change', onChange);
      };
    }

    return () => {
      mounted = false;
    };
  }, []);

  const shouldAnimate = isActive && isFocused && !reduceMotion;
  if (!shouldAnimate) return null;

  if (Platform.OS === 'web') {
    return <WebCanvasOverlay active={shouldAnimate} />;
  }

  return (
    <View pointerEvents="none" style={styles.overlayLayer}>
      {NATIVE_SPECS.map((spec, idx) => (
        <NativeFallingItem key={idx} spec={spec} active={shouldAnimate} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  overlayLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    borderRadius: 18,
    zIndex: 2,
  },
  nativeParticle: {
    position: 'absolute',
    top: 0,
  },
});
