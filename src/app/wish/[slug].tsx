// ♡ from the 資料庫 list: a sheet listing the card's editions and the finishes each was printed in,
// each with a − n + stepper for how many copies are wanted. Changes go straight to the wishlist.

import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { CardThumb, RarityBadge, Stepper, surface } from '@/components/ui';
import { RARITY } from '@/lib/api';
import { cardBySlug } from '@/lib/card-index';
import { tr } from '@/lib/i18n';
import { editionFinishes, editionRank, finishLabel, isCollectorRarity, type Finish } from '@/lib/finish';
import { cardKey, refFromIndex, setWishQuantity, useInventory, useWishlist, wantedOf } from '@/lib/inventory';
import { formatUsd, priceFor, usePrices } from '@/lib/prices';
import { colors, fonts } from '@/theme';

export default function WishEditionSheet() {
  usePrices(); // re-render when new prices arrive
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const entry = cardBySlug.get(slug);
  const wishlist = useWishlist();
  const inventory = useInventory();

  if (!entry) {
    return (
      <View style={styles.fill}>
        <Text style={styles.muted}>{tr('找不到這張卡片', 'Card not found')}</Text>
      </View>
    );
  }

  const wantedAs = (key: string) => {
    const item = wishlist.find((i) => i.key === key);
    return item ? wantedOf(item) : 0;
  };
  const ownedAs = (key: string) => inventory.find((i) => i.key === key)?.quantity ?? 0;
  const total = wishlist.filter((i) => i.slug === slug).reduce((n, i) => n + wantedOf(i), 0);
  const editions = [...entry.e].sort((x, y) => editionRank(x[2] === entry.d, x[3]) - editionRank(y[2] === entry.d, y[3]));

  // collapsable={false}: a form sheet expects one container here.
  return (
    <View style={styles.fill} collapsable={false}>
      <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={2}>
              {entry.n}
            </Text>
            <Text style={styles.muted}>{tr(
                `選擇版本和數量加入願望清單${total > 0 ? ` · 已想要 ${total} 張` : ''}`,
                `Pick editions and quantities for your wishlist${total > 0 ? ` · ${total} wanted` : ''}`,
              )}</Text>
          </View>
          <Pressable
            hitSlop={8}
            onPress={() => {
              router.back();
              router.push({ pathname: '/card/[slug]', params: { slug } });
            }}>
            <Text style={styles.link}>{tr('卡片資料 ›', 'Card details ›')}</Text>
          </Pressable>
        </View>

        {editions.map((e) => {
          const [prefix, number, uuid, rarity] = e;
          const code = RARITY[rarity]?.code ?? String(rarity);
          const signed = isCollectorRarity(rarity);
          return (
            <View key={uuid} style={[styles.row, signed && styles.rowSigned]}>
              <CardThumb image={`/cards/images/${uuid}.jpg`} width={44} finish={signed ? 'collector' : undefined} recyclingKey={uuid} />
              <View style={styles.rowText}>
                <View style={styles.titleRow}>
                  <Text style={styles.edition} numberOfLines={1}>
                    {`${signed ? '◆ ' : ''}${prefix} ${number}`}
                  </Text>
                  <RarityBadge code={code} />
                  {uuid === entry.d ? <Text style={styles.tag}>{tr('預設', 'Default')}</Text> : null}
                </View>
                {editionFinishes(e).map((finish) => {
                  const key = cardKey(slug, uuid, finish);
                  const want = wantedAs(key);
                  const have = ownedAs(key);
                  const price = priceFor(uuid, finish);
                  const label = finishLabel(finish, uuid);
                  return (
                    <View key={finish} style={styles.finishRow}>
                      <View style={styles.finishText}>
                        <Text style={[styles.finish, finishText[finish]]} numberOfLines={1}>
                          {label}
                        </Text>
                        <Text style={styles.small} numberOfLines={1}>
                          {price != null ? formatUsd(price) : '—'}
                          {have > 0 ? <Text style={styles.owned}>{tr(`  庫存 ${have}`, `  ${have} owned`)}</Text> : null}
                        </Text>
                      </View>
                      <Stepper
                        label={`${prefix} ${number} ${label}`}
                        value={want}
                        onMinus={() => setWishQuantity(refFromIndex(entry, uuid, finish), want - 1)}
                        onPlus={() => setWishQuantity(refFromIndex(entry, uuid, finish), want + 1)}
                      />
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingTop: 22, gap: 10, paddingBottom: 48 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 4 },
  name: { color: colors.goldLight, fontFamily: fonts.display, fontSize: 22, lineHeight: 28 },
  muted: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  link: { color: colors.gold, fontSize: 14, marginTop: 6 },
  row: { ...surface, flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 10 },
  rowSigned: { borderColor: colors.borderStrong, backgroundImage: 'linear-gradient(150deg, rgba(233,203,131,0.16) 0%, rgba(20,19,23,0) 70%)' },
  rowText: { flex: 1, gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  edition: { color: colors.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  tag: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  finishRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  finishText: { flex: 1 },
  finish: { color: colors.text, fontSize: 14, fontWeight: '700' },
  finishFoil: { color: colors.foil },
  finishSpecial: { color: colors.special },
  finishSigned: { color: colors.gold },
  small: { color: colors.price, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  owned: { color: colors.success, fontWeight: '600' },
});

const finishText: Record<Finish, TextStyle | undefined> = {
  normal: undefined,
  foil: styles.finishFoil,
  special: styles.finishSpecial,
  collector: styles.finishSigned,
};
