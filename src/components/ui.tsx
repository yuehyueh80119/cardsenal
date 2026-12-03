// Small building blocks for the black-and-gold look (see src/theme.ts).

import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image as RNImage, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { imageUrl, originalImageUrl } from '@/lib/api';
import { colors, gradients, radius } from '@/theme';

const MARK = require('../../assets/images/splash-mark.png');

/** Gold-filled (primary) or gold-outlined (secondary) button. */
export function GoldButton({
  label,
  onPress,
  disabled,
  busy,
  variant = 'solid',
  size = 'md',
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  variant?: 'solid' | 'outline';
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const solid = variant === 'solid';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' && styles.buttonSm,
        solid ? styles.solid : styles.outline,
        (disabled || busy) && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}>
      {busy ? (
        <ActivityIndicator color={solid ? colors.onGold : colors.gold} />
      ) : (
        <Text style={[styles.buttonText, size === 'sm' && styles.buttonTextSm, { color: solid ? colors.onGold : colors.gold }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** Small "＋ 庫存" style action inside a list row; gold, or foil-coloured for foils, muted when done. */
export function PillButton({
  label,
  onPress,
  foil,
  done,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  foil?: boolean;
  done?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      disabled={done}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, done ? styles.pillDone : foil ? styles.pillFoil : styles.solid, pressed && styles.pressed]}>
      <Text style={[styles.pillText, done && styles.pillTextDone]}>{label}</Text>
    </Pressable>
  );
}

/** Round icon-sized button (♡, ✕, steppers). */
export function IconButton({
  children,
  onPress,
  accessibilityLabel,
  size = 34,
}: {
  children: ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  size?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.icon, { width: size, height: size, borderRadius: size / 2 }, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

/** − n + */
export function Stepper({ value, onMinus, onPlus, label = '' }: { value: number; onMinus: () => void; onPlus: () => void; label?: string }) {
  return (
    <View style={styles.stepper}>
      <IconButton size={30} accessibilityLabel={`${label}減少一張`} onPress={onMinus}>
        <Text style={styles.stepText}>−</Text>
      </IconButton>
      <Text style={styles.qty}>{value}</Text>
      <IconButton size={30} accessibilityLabel={`${label}增加一張`} onPress={onPlus}>
        <Text style={styles.stepText}>+</Text>
      </IconButton>
    </View>
  );
}

/** Small-caps gold label with a hairline, used above groups. */
export function SectionLabel({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionLabel}>{children}</Text>
      <View style={styles.sectionRule} />
      {right}
    </View>
  );
}

/** Rarity code (C, U, R, SR, UR, CSR…) as a small outlined badge; rarer cards get a gold fill. */
export function RarityBadge({ code }: { code: string }) {
  const rare = /^(SR|UR|CSR|CUR|CPR)$/.test(code);
  return (
    <View style={[styles.rarity, rare && styles.rarityRare]}>
      <Text style={[styles.rarityText, rare && styles.rarityTextRare]}>{code}</Text>
    </View>
  );
}

/** The image to show for an API image path, switching to the official original if ours fails. */
export function useCardImage(path: string, size: 'thumb' | 'full') {
  const [failed, setFailed] = useState<string>();
  const uri = failed === path ? originalImageUrl(path) : imageUrl(path, size);
  return { uri, onError: () => setFailed(path) };
}

/** Card thumbnail with a hairline frame, and a small corner badge for foils (✦) and collector copies (◆). */
export function CardThumb({
  image,
  foil,
  collector,
  width = 46,
  recyclingKey,
}: {
  image: string;
  foil?: boolean;
  collector?: boolean;
  width?: number;
  recyclingKey?: string;
}) {
  const { uri, onError } = useCardImage(image, 'thumb');
  return (
    <View>
      <Image
        source={uri}
        onError={onError}
        style={[styles.thumb, { width, height: Math.round((width * 88) / 63) }]}
        contentFit="cover"
        recyclingKey={recyclingKey}
        transition={120}
      />
      {collector ? (
        <View style={[styles.foilBadge, styles.collectorBadge]} accessibilityLabel="收藏版">
          <Text style={[styles.foilBadgeText, styles.collectorBadgeText]}>◆</Text>
        </View>
      ) : foil ? (
        <View style={styles.foilBadge} accessibilityLabel="閃卡">
          <Text style={styles.foilBadgeText}>✦</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Empty list: the logo mark, a title and an optional action. */
export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyGlow}>
        <RNImage source={MARK} style={styles.emptyMark} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
      {action}
    </View>
  );
}

/** The surface every list row and box sits on. */
export const surface: ViewStyle = {
  backgroundColor: colors.surface,
  borderRadius: radius.md,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: colors.border,
};

const styles = StyleSheet.create({
  button: { borderRadius: radius.md, paddingHorizontal: 22, paddingVertical: 13, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  buttonSm: { paddingHorizontal: 14, paddingVertical: 6, minHeight: 32, borderRadius: radius.pill },
  solid: { backgroundColor: colors.gold, backgroundImage: gradients.gold },
  outline: { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: 'rgba(233,203,131,0.06)' },
  buttonText: { fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
  buttonTextSm: { fontSize: 14 },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  pill: { borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 6, minWidth: 70, alignItems: 'center' },
  pillFoil: { backgroundColor: colors.foil, backgroundImage: gradients.foil },
  pillDone: { backgroundColor: 'rgba(163,207,164,0.14)', borderWidth: 1, borderColor: 'rgba(163,207,164,0.4)' },
  pillText: { color: colors.onGold, fontSize: 13, fontWeight: '700' },
  pillTextDone: { color: colors.success },
  icon: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  stepText: { color: colors.gold, fontSize: 18, fontWeight: '600', lineHeight: 20 },
  qty: { color: colors.text, fontSize: 16, fontWeight: '700', minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 4 },
  sectionLabel: { color: colors.gold, fontSize: 12, fontWeight: '700', letterSpacing: 2 },
  sectionRule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong, opacity: 0.6 },
  rarity: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  rarityRare: { backgroundColor: colors.gold, backgroundImage: gradients.gold, borderColor: colors.gold },
  rarityText: { color: colors.gold, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  rarityTextRare: { color: colors.onGold },
  thumb: { borderRadius: 5, backgroundColor: colors.surfaceRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  foilBadge: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.foil,
    backgroundImage: gradients.foil,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  collectorBadge: { backgroundColor: colors.gold, backgroundImage: gradients.gold },
  collectorBadgeText: { color: colors.onGold },
  foilBadgeText: { color: colors.onFoil, fontSize: 10, fontWeight: '900' },
  empty: { alignItems: 'center', gap: 10, marginTop: 72, paddingHorizontal: 28 },
  emptyGlow: {
    width: 132,
    height: 132,
    borderRadius: 66,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    backgroundImage: 'radial-gradient(circle, rgba(233,203,131,0.16) 0%, rgba(233,203,131,0) 70%)',
  },
  emptyMark: { width: 96, height: 96, opacity: 0.9 },
  emptyTitle: { color: colors.text, fontSize: 20, fontWeight: '700', letterSpacing: 1 },
  emptyBody: { color: colors.textMuted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginBottom: 10 },
});

