// The toast shown by src/lib/toast.ts: a dark-gold pill above the tab bar with an optional 復原.
// Each screen that shows toasts renders its own <ToastHost /> as its last child. Two iOS quirks
// shape this component:
// - a host in the root layout is drawn above the native screens but never receives their touches;
// - views mounted after the screen is up, or faded in by the native animation driver, are drawn
//   but not hit-tested (taps fall through to the list underneath). So the pill stays mounted and
//   is faded in and out by the JS driver.

import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tr } from '@/lib/i18n';
import { hideToast, undoToast, useToast, type Toast } from '@/lib/toast';
import { colors, gradients, radius } from '@/theme';

export function ToastHost() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));
  // The last toast, kept on screen while it fades out.
  const [last, setLast] = useState<Toast | null>(null);
  if (toast && toast !== last) setLast(toast);

  useEffect(() => {
    // useNativeDriver: false, see above.
    Animated.timing(anim, { toValue: toast ? 1 : 0, duration: toast ? 180 : 220, useNativeDriver: false }).start();
  }, [toast, anim]);

  const shown = toast ?? last;
  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: insets.bottom + 12 }]}>
      <Animated.View
        pointerEvents={toast ? 'box-none' : 'none'}
        accessibilityElementsHidden={!toast}
        importantForAccessibility={toast ? 'auto' : 'no-hide-descendants'}
        accessibilityLiveRegion="polite"
        style={[
          styles.toast,
          shown?.foil && styles.toastFoil,
          { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] },
        ]}>
        <Pressable style={styles.body} onPress={hideToast} accessibilityHint={tr('關閉提示', 'Dismisses the message')}>
          <View style={[styles.check, shown?.foil && styles.checkFoil]}>
            <Text style={styles.checkText}>✓</Text>
          </View>
          <View style={styles.text}>
            <Text style={styles.title}>{shown?.title}</Text>
            <Text style={styles.detail} numberOfLines={1}>
              {shown?.detail}
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr(`復原：${shown?.title ?? ''}`, `Undo: ${shown?.title ?? ''}`)}
          disabled={!toast?.undo}
          hitSlop={8}
          onPress={undoToast}
          style={({ pressed }) => [styles.undo, !shown?.undo && styles.hidden, pressed && styles.pressed]}>
          <Text style={styles.undoText}>{tr('復原', 'Undo')}</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // zIndex: without it the screen's scroll view, not the toast, gets the touches on iOS.
  host: { position: 'absolute', left: 14, right: 14, alignItems: 'center', zIndex: 1000 },
  toast: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceRaised,
    backgroundImage: 'linear-gradient(150deg, rgba(233,203,131,0.18) 0%, rgba(32,30,35,0) 60%)',
    boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
  },
  toastFoil: { borderColor: 'rgba(205,178,242,0.5)', backgroundImage: 'linear-gradient(150deg, rgba(205,178,242,0.2) 0%, rgba(32,30,35,0) 60%)' },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gold,
    backgroundImage: gradients.gold,
  },
  checkFoil: { backgroundColor: colors.foil, backgroundImage: gradients.foil },
  checkText: { color: colors.onGold, fontSize: 14, fontWeight: '900' },
  text: { flex: 1, gap: 1 },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  detail: { color: colors.textMuted, fontSize: 12.5 },
  undo: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
  undoText: { color: colors.gold, fontSize: 14, fontWeight: '700' },
  hidden: { opacity: 0 },
  pressed: { opacity: 0.7 },
});
