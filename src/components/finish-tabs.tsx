// The category tabs shared by the inventory and wishlist: 一般 / ✦ 閃卡 / ✧ 特殊閃 /
// ◆ 簽卡 (see lib/finish.ts).

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FINISH_NAME, FINISHES, type Finish } from '@/lib/finish';
import { colors, fonts, gradients, radius } from '@/theme';

/** Section label and empty text for each tab of the inventory and wishlist. */
export const FINISH_GROUPS: Record<Finish, { label: string; empty: string }> = {
  normal: { label: '一般', empty: '還沒有一般卡' },
  foil: { label: '閃卡', empty: '還沒有閃卡' },
  special: { label: '特殊閃 · Curio / Quicksilver', empty: '還沒有特殊閃（Curio / Quicksilver）' },
  collector: { label: '簽卡 · CSR / CUR / CPR', empty: '還沒有簽卡（CSR / CUR / CPR）' },
};

const activeFill = { normal: 'gold', collector: 'gold', foil: 'foil', special: 'special' } as const;

/** Tabs with a count each (inventory, wishlist). */
export function FinishTabs({ counts, current, onPick }: { counts: Record<Finish, number>; current: Finish; onPick: (f: Finish) => void }) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {FINISHES.map((f) => {
        const active = f === current;
        return (
          <Pressable
            key={f}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.tab, active && styles[activeFill[f]]]}
            onPress={() => onPick(f)}>
            <Text style={[styles.tabLabel, active && textOn[activeFill[f]]]} numberOfLines={1}>
              {FINISH_NAME[f]}
            </Text>
            <Text style={[styles.tabCount, active && textOn[activeFill[f]]]}>{counts[f]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const textOn = StyleSheet.create({
  gold: { color: colors.onGold, fontWeight: '700' },
  foil: { color: colors.onFoil, fontWeight: '700' },
  special: { color: colors.onSpecial, fontWeight: '700' },
});

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 3,
    gap: 3,
    marginBottom: 4,
  },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 5, paddingVertical: 9, borderRadius: radius.sm + 1 },
  tabLabel: { color: colors.textSecondary, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  tabCount: { color: colors.textMuted, fontFamily: fonts.displayMedium, fontSize: 13, fontVariant: ['tabular-nums'] },
  gold: { backgroundColor: colors.gold, backgroundImage: gradients.gold },
  foil: { backgroundColor: colors.foil, backgroundImage: gradients.foil },
  special: { backgroundColor: colors.special, backgroundImage: gradients.special },
});
