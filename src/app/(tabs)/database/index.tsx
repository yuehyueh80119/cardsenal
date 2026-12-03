import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FinishToggle } from '@/components/finish-toggle';
import { ToastHost } from '@/components/toast';
import { CardThumb, IconButton, PillButton } from '@/components/ui';
import { cardIndex } from '@/lib/card-index';
import { addCardToInventory, addCardToWishlist, removeCardsFromWishlist } from '@/lib/collection-actions';
import { costLabel, ELEMENT_COLORS, ELEMENTS, filterCatalog, titleCase, TYPES } from '@/lib/catalog';
import {
  refFromIndex,
  useInventory,
  useWishlist,
} from '@/lib/inventory';
import type { IndexEntry } from '@/lib/match';
import { finishOf, FINISH_NAME, isCollectorEdition, isCollectorRarity, type Finish } from '@/lib/finish';
import { finishPrice, formatUsd, lowestPrice } from '@/lib/prices';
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
  /** What ＋ / ♡ add for a card: its default edition in the switch's finish, or 簽卡 when that edition is CSR / CUR / CPR. */
  const finishFor = (c: IndexEntry): Finish => (isCollectorEdition(c.d) ? 'collector' : foil ? 'foil' : 'normal');
  // ♡ follows the switch: filled when any edition of the card is wished in that finish.
  const wished = useMemo(() => new Set(wishlist.map((i) => `${i.slug}:${finishOf(i)}`)), [wishlist]);
  const isWished = (c: IndexEntry) => wished.has(`${c.s}:${finishFor(c)}`);

  const toggleWish = (c: IndexEntry) => {
    const finish = finishFor(c);
    if (isWished(c)) removeCardsFromWishlist(wishlist.filter((i) => i.slug === c.s && finishOf(i) === finish).map((i) => i.key));
    else addCardToWishlist(refFromIndex(c, undefined, foil));
  };

  const renderItem = ({ item: c }: { item: IndexEntry }) => {
    const count = owned.get(c.s) ?? 0;
    const finish = finishFor(c);
    const suffix = finish === 'normal' ? '' : `（${FINISH_NAME[finish]}）`;
    const wishedNow = isWished(c);
    // Several editions: ＋ opens a sheet to pick one (src/app/add/[slug].tsx); one edition: added at once.
    const multi = c.e.length > 1;
    const signedCount = c.e.filter((e) => isCollectorRarity(e[3])).length;
    // Price of the edition "＋ 庫存" adds; else the cheapest edition.
    const own = finishPrice(c.d, foil);
    const low = own == null ? lowestPrice(c, foil) : null;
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
            {own != null ? <Text style={styles.price}>{formatUsd(own)}</Text> : null}
            {low != null ? <Text style={styles.price}>{formatUsd(low)} 起</Text> : null}
            {multi ? `${own != null || low != null ? '  ' : ''}${c.e.length} 個版本` : ''}
            {signedCount > 0 ? <Text style={styles.signed}>{` · ◆ 簽卡 ${signedCount}`}</Text> : null}
            {count > 0 ? <Text style={styles.owned}>{`${own != null || low != null || multi ? '  ' : ''}庫存 ${count} 張`}</Text> : null}
          </Text>
        </View>
        <IconButton
          accessibilityLabel={`把 ${c.n}${suffix} ${wishedNow ? '移出' : '加入'}願望清單`}
          onPress={() => toggleWish(c)}>
          <Text style={[styles.heart, wishedNow && (finish === 'foil' ? styles.heartFoil : styles.heartOn)]}>{wishedNow ? '♥' : '♡'}</Text>
        </IconButton>
        <PillButton
          label={multi || finish === 'normal' ? '＋ 庫存' : `＋ ${FINISH_NAME[finish]}`}
          accessibilityLabel={multi ? `選擇 ${c.n} 的版本加入庫存` : `把 ${c.n}${suffix} 加入庫存`}
          foil={!multi && finish === 'foil'}
          onPress={() =>
            multi
              ? router.push({ pathname: '/add/[slug]', params: { slug: c.s } })
              : addCardToInventory(refFromIndex(c, undefined, foil))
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
            <View style={styles.countRow}>
              <Text style={styles.count}>
                <Text style={styles.countNum}>{results.length.toLocaleString()}</Text> 張卡片
              </Text>
              <FinishToggle foil={foil} onChange={setFoil} />
            </View>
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
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16, marginTop: 2 },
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
  price: { color: colors.price, fontWeight: '700' },
  owned: { color: colors.success, fontSize: 12, fontWeight: '600' },
  signed: { color: colors.gold, fontSize: 12, fontWeight: '600' },
  heart: { color: colors.textSecondary, fontSize: 17, lineHeight: 20 },
  heartOn: { color: colors.gold },
  heartFoil: { color: colors.foil },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 40 },
});
