import { Pressable, StyleSheet, Text, View } from 'react-native';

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
            <Text style={[styles.text, active && styles.textActive]}>{value ? '✦ 閃卡' : '一般'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const FOIL_COLOR = '#c58bff';

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', backgroundColor: '#2a2a2e', borderRadius: 14, padding: 2 },
  segment: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12 },
  normalActive: { backgroundColor: '#208AEF' },
  foilActive: { backgroundColor: FOIL_COLOR },
  text: { color: '#c8c8cc', fontSize: 13, fontWeight: '600' },
  textActive: { color: '#fff' },
});
