import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput } from 'react-native';

import { cardIndex } from '@/lib/card-index';
import { searchByName } from '@/lib/match';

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
            placeholder="輸入英文卡名，例如 Lorraine"
            placeholderTextColor="#777"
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
          query ? <Text style={styles.empty}>沒有符合「{query}」的卡片</Text> : <Text style={styles.empty}>共 {cardIndex.length} 張卡片</Text>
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
  fill: { flex: 1, backgroundColor: '#000' },
  input: { margin: 12, padding: 12, borderRadius: 10, backgroundColor: '#1c1c1f', color: '#fff', fontSize: 16 },
  item: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#333' },
  name: { color: '#fff', fontSize: 16, fontWeight: '600' },
  sets: { color: '#8a8f98', fontSize: 13, marginTop: 2 },
  empty: { color: '#8a8f98', textAlign: 'center', marginTop: 24 },
});
