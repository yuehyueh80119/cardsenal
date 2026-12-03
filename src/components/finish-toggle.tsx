import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, gradients } from '@/theme';

/** Normal / foil switch: which finish the "add to inventory" buttons add. */
export function FinishToggle({ foil, onChange }: { foil: boolean; onChange: (foil: boolean) => void }) {
  return (
    <View style={styles.wrap} accessibilityRole="radiogroup">
      {[false, true].map((value) => {
        const active = foil === value;
        return (
          <Pressable
            key={String(value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            hitSlop={4}
            style={[styles.segment, active && (value ? styles.foilActive : styles.normalActive)]}
            onPress={() => onChange(value)}>
            <Text style={[styles.text, active && (value ? styles.textFoil : styles.textActive)]}>{value ? '✦ 閃卡' : '一般'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceRaised,
    borderRadius: 14,
    padding: 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  segment: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12 },
  normalActive: { backgroundColor: colors.gold, backgroundImage: gradients.gold },
  foilActive: { backgroundColor: colors.foil, backgroundImage: gradients.foil },
  text: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  textActive: { color: colors.onGold, fontWeight: '700' },
  textFoil: { color: colors.onFoil, fontWeight: '700' },
});
