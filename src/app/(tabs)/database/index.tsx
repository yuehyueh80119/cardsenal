import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FinishToggle, FOIL_COLOR } from '@/components/finish-toggle';
import { imageUrl } from '@/lib/api';
import { cardIndex } from '@/lib/card-index';
import { costLabel, ELEMENT_COLORS, ELEMENTS, filterCatalog, titleCase, TYPES } from '@/lib/catalog';
import {
  addToInventory,
  addToWishlist,
  refFromIndex,
  removeFromWishlist,
  useInventory,
  useWishlist,
} from '@/lib/inventory';
import type { IndexEntry } from '@/lib/match';
import { finishPrice, formatUsd, lowestPrice } from '@/lib/prices';

function Chip({ label, active, color, onPress }: { label: string; active: boolean; color?: string; onPress: () => void }) {
  return (
    <Pressable style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      {color ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export default function DatabaseScreen() {
  const [query, setQuery] = useState('');
  const [element, setElement] = useState<string>();
  const [type, setType] = useState<string>();
  /** "＋" buttons add foils, and prices shown are foil prices */
  const [foil, setFoil] = useState(false);
  const inventory = useInventory();
  const wishlist = useWishlist();

  const results = useMemo(() => filterCatalog(cardIndex, { query, element, type }), [query, element, type]);
  const owned = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of inventory) m.set(i.slug, (m.get(i.slug) ?? 0) + i.quantity);
    return m;
  }, [inventory]);
  // ♡ follows the normal/foil switch: filled when any edition of the card is wished in that finish.
  const wished = useMemo(
    () => new Set(wishlist.filter((i) => !!i.foil === foil).map((i) => i.slug)),
    [wishlist, foil],
  );

  const toggleWish = (c: IndexEntry) => {
    if (wished.has(c.s))
      wishlist.filter((i) => i.slug === c.s && !!i.foil === foil).forEach((i) => removeFromWishlist(i.key));
    else addToWishlist(refFromIndex(c, undefined, foil));
  };

  const renderItem = ({ item: c }: { item: IndexEntry }) => {
    const count = owned.get(c.s) ?? 0;
    // Price of the edition "＋ 庫存" adds; else the cheapest edition.
    const own = finishPrice(c.d, foil);
    const low = own == null ? lowestPrice(c, foil) : null;
    return (
      <Pressable style={styles.row} onPress={() => router.push({ pathname: '/card/[slug]', params: { slug: c.s } })}>
        <Image source={imageUrl(`/cards/images/${c.d}.jpg`)} style={styles.thumb} contentFit="cover" recyclingKey={c.s} />
        <View style={styles.rowText}>
          <Text style={styles.name} numberOfLines={1}>
            {c.n}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            <Text style={{ color: ELEMENT_COLORS[c.el] ?? '#aaa' }}>{titleCase(c.el)}</Text>
            {' · '}
            {c.t.map(titleCase).join(' ')}
            {c.co ? ` · ${costLabel(c.co)}` : ''}
          </Text>
          {own != null || low != null || count > 0 ? (
            <Text style={styles.meta} numberOfLines={1}>
              {own != null ? <Text style={styles.price}>{formatUsd(own)}</Text> : null}
              {low != null ? <Text style={styles.price}>{formatUsd(low)} 起</Text> : null}
              {(own != null || low != null) && count > 0 ? '  ' : ''}
              {count > 0 ? <Text style={styles.owned}>庫存 {count} 張</Text> : null}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityLabel={`把 ${c.n}${foil ? '（閃卡）' : ''} ${wished.has(c.s) ? '移出' : '加入'}願望清單`}
          hitSlop={6}
          style={styles.iconButton}
          onPress={() => toggleWish(c)}>
          <Text style={[styles.heart, wished.has(c.s) && (foil ? styles.heartFoil : styles.heartOn)]}>{wished.has(c.s) ? '♥' : '♡'}</Text>
        </Pressable>
        <Pressable
          accessibilityLabel={`把 ${c.n}${foil ? '（閃卡）' : ''} 加入庫存`}
          hitSlop={6}
          style={[styles.addButton, foil && styles.addButtonFoil]}
          onPress={() => addToInventory(refFromIndex(c, undefined, foil))}>
          <Text style={styles.addButtonText}>{foil ? '＋ 閃卡' : '＋ 庫存'}</Text>
        </Pressable>
      </Pressable>
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: '搜尋卡名（英文）',
            autoCapitalize: 'none',
            hideWhenScrolling: false,
            onChangeText: (e) => setQuery(e.nativeEvent.text),
          },
        }}
      />
      <FlatList
        style={styles.fill}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        data={results}
        keyExtractor={(c) => c.s}
        renderItem={renderItem}
        initialNumToRender={12}
        windowSize={7}
        ListHeaderComponent={
          <View style={styles.filters}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label="全部元素" active={!element} onPress={() => setElement(undefined)} />
              {ELEMENTS.map((el) => (
                <Chip
                  key={el}
                  label={titleCase(el)}
                  color={ELEMENT_COLORS[el]}
                  active={element === el}
                  onPress={() => setElement(element === el ? undefined : el)}
                />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label="全部類型" active={!type} onPress={() => setType(undefined)} />
              {TYPES.map((t) => (
                <Chip key={t} label={titleCase(t)} active={type === t} onPress={() => setType(type === t ? undefined : t)} />
              ))}
            </ScrollView>
            <View style={styles.countRow}>
              <Text style={styles.count}>{results.length.toLocaleString()} 張卡片</Text>
              <FinishToggle foil={foil} onChange={setFoil} />
            </View>
          </View>
        }
        ListEmptyComponent={<Text style={styles.empty}>沒有符合條件的卡片</Text>}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  filters: { gap: 8, paddingTop: 4, paddingBottom: 8 },
  chips: { gap: 6, paddingHorizontal: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#1c1c1f', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  chipActive: { backgroundColor: '#ffd700' },
  chipText: { color: '#ddd', fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: '#000' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  count: { color: '#8a8f98', fontSize: 12 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16 },
  addButtonFoil: { backgroundColor: FOIL_COLOR },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  thumb: { width: 40, height: 56, borderRadius: 4, backgroundColor: '#1a1a1a' },
  rowText: { flex: 1, gap: 2 },
  name: { color: '#fff', fontSize: 15, fontWeight: '600' },
  meta: { color: '#8a8f98', fontSize: 12 },
  price: { color: '#7cd992', fontWeight: '600' },
  owned: { color: '#7cc4ff', fontSize: 12, fontWeight: '600' },
  iconButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1c1c1f' },
  heart: { color: '#ddd', fontSize: 18, lineHeight: 20 },
  heartOn: { color: '#ff5c8a' },
  heartFoil: { color: FOIL_COLOR },
  addButton: { backgroundColor: '#208AEF', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  addButtonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  empty: { color: '#8a8f98', textAlign: 'center', marginTop: 40 },
});
