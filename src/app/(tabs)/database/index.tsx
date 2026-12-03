import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ToastHost } from '@/components/toast';
import { CardThumb, IconButton, PillButton } from '@/components/ui';
import { cardIndex } from '@/lib/card-index';
import { addCardToInventory } from '@/lib/collection-actions';
import { costLabel, ELEMENT_COLORS, ELEMENTS, filterCatalog, titleCase, TYPES } from '@/lib/catalog';
import {
  refFromIndex,
  useInventory,
  useWishlist,
} from '@/lib/inventory';
import type { IndexEntry } from '@/lib/match';
import { editionFinishes } from '@/lib/finish';
import { colors, gradients } from '@/theme';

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
  const inventory = useInventory();
  const wishlist = useWishlist();

  /** slug → how many edition × finish choices the card has (1 means ＋ adds it at once). */
  const choices = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of cardIndex) m.set(c.s, c.e.reduce((n, e) => n + editionFinishes(e).length, 0));
    return m;
  }, []);

  const results = useMemo(() => filterCatalog(cardIndex, { query, element, type }), [query, element, type]);
  const count = (items: { slug: string; quantity?: number }[]) => {
    const m = new Map<string, number>();
    for (const i of items) m.set(i.slug, (m.get(i.slug) ?? 0) + (i.quantity ?? 1));
    return m;
  };
  const owned = useMemo(() => count(inventory), [inventory]);
  const wanted = useMemo(() => count(wishlist), [wishlist]);

  const renderItem = ({ item: c }: { item: IndexEntry }) => {
    const have = owned.get(c.s) ?? 0;
    const want = wanted.get(c.s) ?? 0;
    // Anything but a single edition × finish: ＋ opens the edition sheet (src/app/add/[slug].tsx).
    const multi = choices.get(c.s) !== 1;
    return (
      <Pressable
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        onPress={() => router.push({ pathname: '/card/[slug]', params: { slug: c.s } })}>
        <CardThumb image={`/cards/images/${c.d}.jpg`} width={42} recyclingKey={c.s} />
        <View style={styles.rowText}>
          <Text style={styles.name} numberOfLines={1}>
            {c.n}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            <Text style={{ color: ELEMENT_COLORS[c.el] ?? colors.textMuted }}>{titleCase(c.el)}</Text>
            {' · '}
            {c.t.map(titleCase).join(' ')}
            {c.co ? ` · ${costLabel(c.co)}` : ''}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {c.e.length > 1 ? `${c.e.length} 個版本` : '1 個版本'}
            {have > 0 ? <Text style={styles.owned}>{`  庫存 ${have}`}</Text> : null}
            {want > 0 ? <Text style={styles.wanted}>{`  想要 ${want}`}</Text> : null}
          </Text>
        </View>
        {/* ♡ opens a sheet to pick the edition, finish and how many are wanted (src/app/wish/[slug].tsx). */}
        <IconButton
          accessibilityLabel={`選擇 ${c.n} 的版本和數量加入願望清單`}
          onPress={() => router.push({ pathname: '/wish/[slug]', params: { slug: c.s } })}>
          <Text style={[styles.heart, want > 0 && styles.heartOn]}>{want > 0 ? '♥' : '♡'}</Text>
        </IconButton>
        <PillButton
          label="＋ 庫存"
          accessibilityLabel={multi ? `選擇 ${c.n} 的版本加入庫存` : `把 ${c.n} 加入庫存`}
          onPress={() =>
            multi
              ? router.push({ pathname: '/add/[slug]', params: { slug: c.s } })
              : addCardToInventory(refFromIndex(c, c.e[0]?.[2], editionFinishes(c.e[0])[0]))
          }
        />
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
            <Text style={[styles.count, styles.countRow]}>
              <Text style={styles.countNum}>{results.length.toLocaleString()}</Text> 張卡片
            </Text>
          </View>
        }
        ListEmptyComponent={<Text style={styles.empty}>沒有符合條件的卡片</Text>}
      />
      <ToastHost />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  filters: { gap: 8, paddingTop: 4, paddingBottom: 10 },
  chips: { gap: 6, paddingHorizontal: 16 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipActive: { backgroundColor: colors.gold, backgroundImage: gradients.gold, borderColor: colors.gold },
  chipText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: colors.onGold, fontWeight: '700' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  count: { color: colors.textMuted, fontSize: 12 },
  countNum: { color: colors.gold, fontWeight: '700' },
  countRow: { marginHorizontal: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  pressed: { backgroundColor: colors.surface },
  rowText: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.textMuted, fontSize: 12 },
  owned: { color: colors.success, fontSize: 12, fontWeight: '600' },
  wanted: { color: colors.gold, fontSize: 12, fontWeight: '600' },
  heart: { color: colors.textSecondary, fontSize: 17, lineHeight: 20 },
  heartOn: { color: colors.gold },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 40 },
});

