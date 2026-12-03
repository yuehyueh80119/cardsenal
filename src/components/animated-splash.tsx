// Plays a short intro over the app on launch, then removes itself.
//
// The native splash (app.json, expo-splash-screen) can only show a still image, so it shows
// the same logo as the first frame here; as soon as this view is on screen the native splash is
// hidden and the intro takes over: a gold scan line sweeps across the card, the logo pulses,
// and everything fades into the app. JS only, so it works without rebuilding the app.

import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

export const SPLASH_BACKGROUND = '#0B0B0D';
const GOLD = '#E9CB83';

// Same layout as assets/images/splash-icon.png (720 × 600) at imageWidth 240 in app.json:
// the mark is 432 px wide (144), then a 48 px gap (16), then the 720 × 120 wordmark (240 × 40).
const MARK = 144;
const GAP = 16;
const WORD_W = 240;
const WORD_H = 40;
// The scan frame inside the mark spans about 8–136 of its 144 points.
const SCAN_FROM = 14;
const SCAN_TO = 128;

// A soft glow without blur: stacked faint circles, denser towards the middle.
const GLOW_RINGS = [2.0, 1.75, 1.5, 1.3, 1.1, 0.9].map((f) => Math.round(MARK * f));

const SCAN_MS = 700;
const EXIT_AT = 1050;
const EXIT_MS = 300;

if (Platform.OS !== 'web') {
  // Keep the native splash until the intro below is on screen, then swap without a fade.
  SplashScreen.preventAutoHideAsync().catch(() => {});
  SplashScreen.setOptions({ fade: false, duration: 0 });
}

export function AnimatedSplash() {
  const [done, setDone] = useState(Platform.OS === 'web');
  const reduceMotion = useReducedMotion();

  const scanY = useSharedValue(SCAN_FROM);
  const scanOpacity = useSharedValue(0);
  const markScale = useSharedValue(1);
  const glow = useSharedValue(0);
  // Android's native splash only shows the mark, so the wordmark fades in there.
  const word = useSharedValue(Platform.OS === 'android' ? 0 : 1);
  const fade = useSharedValue(1);
  const zoom = useSharedValue(1);

  useEffect(() => {
    if (done) return;
    const ease = Easing.inOut(Easing.cubic);
    const exitAt = reduceMotion ? 400 : EXIT_AT;
    word.value = withTiming(1, { duration: 350 });
    if (!reduceMotion) {
      scanOpacity.value = withSequence(
        withTiming(1, { duration: 120 }),
        withDelay(SCAN_MS - 240, withTiming(1, { duration: 0 })),
        withTiming(0, { duration: 160 }),
      );
      scanY.value = withTiming(SCAN_TO, { duration: SCAN_MS, easing: ease });
      markScale.value = withDelay(
        SCAN_MS - 150,
        withSequence(withTiming(1.05, { duration: 180, easing: ease }), withTiming(1, { duration: 220, easing: ease })),
      );
      glow.value = withDelay(
        SCAN_MS - 250,
        withSequence(withTiming(1, { duration: 250 }), withTiming(0, { duration: 450 })),
      );
      zoom.value = withDelay(exitAt, withTiming(1.08, { duration: EXIT_MS, easing: ease }));
    }
    fade.value = withDelay(exitAt, withTiming(0, { duration: EXIT_MS }));
    const timer = setTimeout(() => setDone(true), exitAt + EXIT_MS + 50);
    return () => clearTimeout(timer);
  }, [done, reduceMotion, scanY, scanOpacity, markScale, glow, word, fade, zoom]);

  const rootStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ scale: zoom.value }] }));
  const markStyle = useAnimatedStyle(() => ({ transform: [{ scale: markScale.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 0.9 + glow.value * 0.15 }] }));
  const scanStyle = useAnimatedStyle(() => ({ opacity: scanOpacity.value, transform: [{ translateY: scanY.value }] }));
  const wordStyle = useAnimatedStyle(() => ({ opacity: word.value }));

  if (done) return null;

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, rootStyle]}
      pointerEvents="none"
      onLayout={() => SplashScreen.hideAsync().catch(() => {})}>
      <Animated.View style={[styles.content, contentStyle]}>
        <View style={styles.markBox}>
          <Animated.View style={[styles.glowBox, glowStyle]}>
            {GLOW_RINGS.map((size) => (
              <View key={size} style={[styles.glowRing, { width: size, height: size, borderRadius: size / 2 }]} />
            ))}
          </Animated.View>
          <Animated.View style={markStyle}>
            <Image source={require('../../assets/images/splash-mark.png')} style={styles.mark} />
          </Animated.View>
          <Animated.View style={[styles.scan, scanStyle]}>
            <View style={styles.scanTrail} />
            <View style={styles.scanLine} />
          </Animated.View>
        </View>
        <Animated.View style={[{ height: WORD_H, marginTop: GAP }, wordStyle]}>
          <Image source={require('../../assets/images/splash-wordmark.png')} style={styles.word} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: SPLASH_BACKGROUND, alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  content: { alignItems: 'center' },
  markBox: { width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center' },
  mark: { width: MARK, height: MARK },
  glowBox: { position: 'absolute', width: MARK * 2, height: MARK * 2, alignItems: 'center', justifyContent: 'center' },
  glowRing: { position: 'absolute', backgroundColor: GOLD, opacity: 0.035 },
  scan: { position: 'absolute', top: 0, left: 12, right: 12, height: 0 },
  scanTrail: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 10, backgroundColor: GOLD, opacity: 0.1, borderRadius: 2 },
  scanLine: { position: 'absolute', bottom: -1, left: 0, right: 0, height: 2, backgroundColor: GOLD, borderRadius: 1 },
  word: { width: WORD_W, height: WORD_H },
});
