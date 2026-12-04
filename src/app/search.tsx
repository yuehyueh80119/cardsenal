import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput } from 'react-native';

import { cardIndex } from '@/lib/card-index';
import { formatNumber, tr } from '@/lib/i18n';
import { searchByName } from '@/lib/match';
import { colors, radius } from '@/theme';

export default function SearchScreen() {
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchByName(query, cardIndex, 50), [query]);

  return (
    <FlatList
        style={styles.fill}
        // The iOS header is translucent: let the list inset itself below it.
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={
          <TextInput
            style={styles.input}
            placeholder={tr('輸入英文卡名，例如 Lorraine', 'Card name, e.g. Lorraine')}
            placeholderTextColor={colors.textFaint}
            selectionColor={colors.gold}
            value={query}
            onChangeText={setQuery}
            autoFocus
            autoCorrect={false}
            autoCapitalize="none"
            keyboardType="ascii-capable"
            clearButtonMode="while-editing"
          />
        }
        data={results}
        keyExtractor={(c) => c.s}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          query ? (
            <Text style={styles.empty}>{tr(`沒有符合「${query}」的卡片`, `No cards match "${query}"`)}</Text>
          ) : (
            <Text style={styles.empty}>
              {tr(`共 ${cardIndex.length} 張卡片`, `${formatNumber(cardIndex.length)} cards`)}
            </Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.item}
            onPress={() => router.push({ pathname: '/card/[slug]', params: { slug: item.s } })}>
            <Text style={styles.name}>{item.n}</Text>
            <Text style={styles.sets} numberOfLines={1}>
              {[...new Set(item.e.map((e) => e[0]))].join(' · ')}
            </Text>
          </Pressable>
        )}
      />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  input: {
    margin: 12,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 16,
  },
  item: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  sets: { color: colors.gold, fontSize: 12, marginTop: 3, letterSpacing: 1, opacity: 0.8 },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 24 },
});
