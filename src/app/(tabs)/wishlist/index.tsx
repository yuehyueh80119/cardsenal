import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FINISH_GROUPS, FinishTabs } from '@/components/finish-tabs';
import { ToastHost } from '@/components/toast';
import { CardThumb, EmptyState, GoldButton, IconButton, RarityBadge, SectionLabel, Stepper, surface } from '@/components/ui';
import { removeCardsFromWishlist } from '@/lib/collection-actions';
import { matchesCard } from '@/lib/catalog';
import { FINISH_NAME, finishLabel, finishOf, FINISHES, type Finish } from '@/lib/finish';
import { formatNumber, plural, tr } from '@/lib/i18n';
import { setWishQuantity, useInventory, useWishlist, wantedOf, type WishlistItem } from '@/lib/inventory';
import { formatUsd, itemPrice, usePrices } from '@/lib/prices';
import { colors, fonts, gradients } from '@/theme';

export default function WishlistScreen() {
  const items = useWishlist();
  usePrices(); // re-render when new prices arrive
  const inventory = useInventory();
  const ownedOf = (key: string) => inventory.find((i) => i.key === key)?.quantity ?? 0;
  // Counts and costs are per copy wanted.
  const copies = (list: WishlistItem[]) => list.reduce((n, i) => n + wantedOf(i), 0);
  const costOf = (list: WishlistItem[]) => list.reduce((sum, i) => sum + (itemPrice(i) ?? 0) * wantedOf(i), 0);
  const cost = costOf(items);
  // Same tabs as the inventory; opens on the first one with cards, then the choice stays.
  // The search narrows the tabs and the list; the summary above stays the whole wishlist's.
  const [query, setQuery] = useState('');
  const shown = items.filter((i) => matchesCard(i, query));
  const groups = FINISHES.map((key) => ({ key, ...FINISH_GROUPS[key], items: shown.filter((i) => finishOf(i) === key) }));
  const [picked, setPicked] = useState<Finish>();
  const pickedGroup = groups.find((g) => g.key === picked);
  const current =
    (pickedGroup && (pickedGroup.items.length > 0 || !query) ? pickedGroup : undefined) ??
    groups.find((g) => g.items.length > 0) ??
    pickedGroup ??
    groups[0];
  const groupCost = costOf(current.items);

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: tr('搜尋卡名', 'Search card name'),
            autoCapitalize: 'none',
            hideWhenScrolling: false,
            onChangeText: (e) => setQuery(e.nativeEvent.text),
          },
        }}
      />
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled">
        {items.length === 0 ? (
          <EmptyState
            title={tr('願望清單是空的', 'Your wishlist is empty')}
            body={tr('掃描或搜尋卡名，在卡片資料頁點 ♡，把想要的卡片加進來。', "Scan or search for a card, then tap ♡ on its page to add it here.")}
            action={<GoldButton label={tr('搜尋卡片', 'Search cards')} onPress={() => router.push('/search')} />}
          />
        ) : (
          <>
            <View style={styles.summary}>
              <View>
                <Text style={styles.summaryEyebrow}>{tr('WISHLIST · 想要', 'WISHLIST')}</Text>
                <View style={styles.countRow}>
                  <Text style={styles.summaryCount}>{copies(items)}</Text>
                  <Text style={styles.summaryUnit}>{tr('張卡片', plural(copies(items), 'card', 'cards'))}</Text>
                </View>
              </View>
              <View style={styles.summaryRight}>
                <Text style={styles.summaryEyebrow}>{tr('全部買齊約', 'To complete')}</Text>
                <Text style={styles.summaryCost}>{formatUsd(cost)}</Text>
              </View>
            </View>

            <FinishTabs
              counts={Object.fromEntries(groups.map((g) => [g.key, copies(g.items)])) as Record<Finish, number>}
              current={current.key}
              onPick={setPicked}
            />

            {current.items.length > 0 ? (
              <SectionLabel right={<Text style={styles.price}>{formatUsd(groupCost)}</Text>}>
                {tr(
                  `${current.label} · ${copies(current.items)} 張`,
                  `${current.label} · ${formatNumber(copies(current.items))} ${plural(copies(current.items), 'card', 'cards')}`,
                )}
              </SectionLabel>
            ) : (
              <Text style={styles.groupEmpty}>{query ? tr(`找不到「${query}」`, `No matches for "${query}"`) : current.empty}</Text>
            )}

            {current.items.map((item) => {
              const owned = ownedOf(item.key);
              const want = wantedOf(item);
              const { addedAt: _, quantity: __, ...ref } = item;
              const price = itemPrice(item);
              const finish = finishOf(item);
              return (
                <Pressable
                  key={item.key}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                  onPress={() => router.push({ pathname: '/card/[slug]', params: { slug: item.slug, edition: item.editionUuid } })}>
                  <CardThumb image={item.image} finish={finish} />
                  <View style={styles.rowText}>
                    <Text style={styles.name} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View style={styles.metaRow}>
                      <Text style={styles.muted}>{item.editionLabel}</Text>
                      <RarityBadge code={item.rarity} />
                      {price != null ? <Text style={[styles.price, finish === 'foil' && styles.foil, finish === 'special' && styles.special]}>{formatUsd(price)}</Text> : null}
                    </View>
                    {finish === 'special' ? <Text style={styles.specialName}>{finishLabel(finish, item.editionUuid)}</Text> : null}
                    <View style={styles.countsRow}>
                      <Text style={styles.countLabel}>{tr('想要', 'Want')}</Text>
                      <Stepper
                        compact
                        label={tr(`${item.name} 想要的數量`, `${item.name} wanted`)}
                        value={want}
                        onMinus={() => (want <= 1 ? removeCardsFromWishlist([item.key]) : setWishQuantity(ref, want - 1))}
                        onPlus={() => setWishQuantity(ref, want + 1)}
                      />
                      {/* Stock of this edition in this finish only: other finishes don't count. */}
                      <Text style={styles.countLabel}>{tr(`${FINISH_NAME[finish]}庫存 ${owned}`, `${FINISH_NAME[finish]} owned ${owned}`)}</Text>
                      {owned >= want ? <Text style={[styles.countLabel, styles.owned]}>{tr('已收滿', 'Complete')}</Text> : null}
                    </View>
                  </View>
                  <IconButton size={30} accessibilityLabel={tr(`把 ${item.name} 移出願望清單`, `Remove ${item.name} from wishlist`)} onPress={() => removeCardsFromWishlist([item.key])}>
                    <Text style={styles.removeText}>✕</Text>
                  </IconButton>
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>
      <ToastHost />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 10, paddingBottom: 32 },
  summary: {
    ...surface,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    padding: 16,
    marginBottom: 6,
    borderColor: colors.borderStrong,
    backgroundImage: 'linear-gradient(150deg, rgba(233,203,131,0.16) 0%, rgba(20,19,23,0) 70%)',
  },
  summaryRight: { alignItems: 'flex-end' },
  summaryEyebrow: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  summaryCount: { color: colors.text, fontFamily: fonts.display, fontSize: 30, marginTop: 2 },
  countRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  summaryUnit: { fontSize: 14, color: colors.textMuted, fontWeight: '600' },
  summaryCost: { color: colors.goldLight, fontFamily: fonts.displayMedium, fontSize: 22, marginTop: 4, fontVariant: ['tabular-nums'] },
  row: { ...surface, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, backgroundImage: gradients.surfaceSheen },
  pressed: { opacity: 0.8 },
  rowText: { flex: 1, gap: 3 },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  muted: { color: colors.textMuted, fontSize: 13 },
  price: { color: colors.price, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  foil: { color: colors.foil },
  special: { color: colors.special },
  specialName: { color: colors.special, fontSize: 12, fontWeight: '700' },
  groupEmpty: { color: colors.textMuted, fontSize: 14, textAlign: 'center', marginVertical: 32 },
  owned: { color: colors.success },
  countsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  countLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  removeText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
});
