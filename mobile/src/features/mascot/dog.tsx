import type { Mascot } from '@two-cents/shared/contracts';
import type { MascotMood } from '@two-cents/shared/domain';
import { useEffect, useMemo } from 'react';
import { Animated, Easing, StyleSheet, useAnimatedValue, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { CollarColors } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

import { ART, type Slice } from './art';

const CANVAS = 720;
/** Where each tail is attached, on the canvas. */
const TAIL: Partial<Record<MascotMood, { x: number; y: number }>> = {
  calm: { x: 490, y: 520 },
  puppy_eyes: { x: 490, y: 520 },
  smile: { x: 520, y: 494 },
  zoomies: { x: 158, y: 440 },
};
const EYES_Y = 292;
const WAGS: Partial<Record<MascotMood, number>> = { calm: 2, puppy_eyes: 1, smile: 8, zoomies: 8 };

const swing = (value: Animated.Value, to: number, duration: number) =>
  Animated.timing(value, { toValue: to, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true });

/**
 * The drawn dog. Purely decorative: whoever shows it says its mood in words (FR-024). It moves for a
 * few seconds when its mood changes or `play` does, never in a loop, and not at all with reduced motion.
 */
export function Dog({
  mood,
  fluff = 1,
  collar = 'red',
  size,
  play,
}: {
  mood: MascotMood;
  fluff?: number;
  collar?: Mascot['collar'];
  size: number;
  /** Change it to make the dog move again; leave it out for a still picture. */
  play?: number;
}) {
  const reduced = useReducedMotion();
  const still = reduced || play === undefined;
  const tail = useAnimatedValue(0);
  const lids = useAnimatedValue(1);
  const hop = useAnimatedValue(0);

  useEffect(() => {
    if (still) return;
    const wag = Animated.sequence([
      Animated.loop(Animated.sequence([swing(tail, 1, 140), swing(tail, -1, 280), swing(tail, 0, 140)]), { iterations: WAGS[mood] ?? 0 }),
      Animated.delay(200),
      swing(lids, 0.1, 80),
      swing(lids, 1, 120),
    ]);
    const jump = Animated.loop(Animated.sequence([swing(hop, 1, 220), swing(hop, 0, 220)]), { iterations: mood === 'zoomies' ? 6 : 0 });
    const all = Animated.parallel(mood === 'zoomies' ? [wag, jump] : [wag]);
    all.start();
    return () => {
      all.stop();
      tail.setValue(0);
      lids.setValue(1);
      hop.setValue(0);
    };
  }, [still, mood, play, tail, lids, hop]);

  const at = (v: number) => (v / CANVAS - 0.5) * size;
  const pivot = TAIL[mood];
  const moves = {
    still: [],
    // React Native turns around the middle, so the pivot is moved there and back.
    tail: pivot
      ? [
          { translateX: at(pivot.x) },
          { translateY: at(pivot.y) },
          { rotate: tail.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] }) },
          { translateX: -at(pivot.x) },
          { translateY: -at(pivot.y) },
        ]
      : [],
    eyes: [{ translateY: at(EYES_Y) }, { scaleY: lids }, { translateY: -at(EYES_Y) }],
  };
  return (
    <View
      testID={`dog-${mood}-${fluff}`}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.08] }) }] },
        ]}>
        {ART[mood].map((slice, i) => (
          <Animated.View key={`${mood}-${i}`} style={[StyleSheet.absoluteFill, { transform: moves[slice.part] }]}>
            <Drawing slice={slice} fluff={fluff} color={CollarColors[collar]} size={size} />
          </Animated.View>
        ))}
      </Animated.View>
    </View>
  );
}

function Drawing({ slice, fluff, color, size }: { slice: Slice; fluff: number; color: string; size: number }) {
  const xml = useMemo(() => {
    const drawn = slice.xml.map((x) => (typeof x === 'string' ? x : x[fluff - 1])).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS} ${CANVAS}">${drawn}</svg>`;
  }, [slice, fluff]);
  return <SvgXml xml={xml} color={color} width={size} height={size} />;
}
