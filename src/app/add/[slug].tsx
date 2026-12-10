// "＋ 庫存" for a card with several editions (from the 資料庫 list): a sheet listing the editions
// with their finishes and prices, so the right one can be added without opening the card page.
// Also opened by the scanner, with `edition`: only the edition read from the card's footer is
// shown, with a link to the others in case the footer was misread.

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ToastHost } from '@/components/toast';
import { CardThumb, PillButton, RarityBadge, surface } from '@/components/ui';
import { RARITY } from '@/lib/api';
import { cardBySlug } from '@/lib/card-index';
import { addCardToInventory } from '@/lib/collection-actions';
import { plural, tr } from '@/lib/i18n';
import { editionFinishes, editionRank, finishName, isCollectorRarity, type Finish } from '@/lib/finish';
import { cardKey, refFromIndex, useInventory } from '@/lib/inventory';
import { formatUsd, priceFor, usePrices } from '@/lib/prices';
import { colors, fonts } from '@/theme';

export default function AddEditionSheet() {
  usePrices(); // re-render when new prices arrive
  const { slug, edition: scanned, unknown } = useLocalSearchParams<{ slug: string; edition?: string; unknown?: string }>();
  const entry = cardBySlug.get(slug);
  const inventory = useInventory();
  const ownedAs = (uuid: string, finish: Finish) => inventory.find((i) => i.key === cardKey(slug, uuid, finish))?.quantity ?? 0;
  const finishesOf = (e: NonNullable<typeof entry>['e'][number]) => editionFinishes(e);
  const [showAll, setShowAll] = useState(false);

  if (!entry) {
    return (
      <View style={styles.fill}>
        <Text style={styles.muted}>{tr('找不到這張卡片', 'Card not found')}</Text>
      </View>
    );
  }

  const all = entry.e
    .filter((e) => finishesOf(e).length > 0)
    .sort((x, y) => editionRank(x[2] === entry.d, x[3]) - editionRank(y[2] === entry.d, y[3]))
    .sort((x, y) => Number(y[2] === scanned) - Number(x[2] === scanned));
  const onlyScanned = !showAll && all.some((e) => e[2] === scanned);
  const editions = onlyScanned ? all.filter((e) => e[2] === scanned) : all;
  const others = all.length - editions.length;

  // collapsable={false}: a form sheet expects one container here, not the scroll view and toast side by side.
  return (
    <View style={styles.fill} collapsable={false}>
      <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={2}>
              {entry.n}
            </Text>
            <Text style={styles.muted}>{onlyScanned
                ? tr('掃描到的版本', 'Scanned edition')
                : tr(
                    `選擇版本加入庫存 · ${all.length} 個版本`,
                    `Choose an edition to add · ${all.length} ${plural(all.length, 'edition', 'editions')}`,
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

        {unknown && !onlyScanned ? (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>
              {/* "CPR" alone: only the rarity was read, not the set and number */}
              {/^C[SUP]R$/.test(unknown) ? tr(`掃描到 ${unknown} 版本`, `Scanned a ${unknown} print`) : tr(`掃描到 ${unknown}`, `Scanned ${unknown}`)}
            </Text>
            <Text style={styles.noticeBody}>
              {tr(
                '官方資料庫還沒有這個版本，可以先選下面的版本，或等資料更新後再加。',
                "This edition isn't in the official database yet. Pick one below, or add it once the data is updated.",
              )}
            </Text>
          </View>
        ) : null}

        {editions.map((e) => {
          const [prefix, number, uuid, rarity] = e;
          const code = RARITY[rarity]?.code ?? String(rarity);
          const signed = isCollectorRarity(rarity);
          // What the edition was printed in (see editionFinishes), narrowed to the category.
          const finishes = finishesOf(e);
          // Each finish counted on its own, e.g. "已有 普卡 2 · 閃卡 1".
          const owned = finishes
            .map((f) => ({ name: finishName(f, uuid), n: ownedAs(uuid, f) }))
            .filter((o) => o.n > 0);
          return (
            <View key={uuid} style={[styles.row, signed && styles.rowSigned]}>
              <CardThumb image={`/cards/images/${uuid}.jpg`} width={44} finish={signed ? 'collector' : undefined} recyclingKey={uuid} />
              <View style={styles.rowText}>
                <View style={styles.titleRow}>
                  <Text style={styles.edition} numberOfLines={1}>
                    {`${signed ? '◆ ' : ''}${prefix} ${number}`}
                  </Text>
                  <RarityBadge code={code} />
                  {uuid === scanned ? <Text style={styles.scanned}>{tr('掃描到', 'Scanned')}</Text> : uuid === entry.d ? <Text style={styles.tag}>{tr('預設', 'Default')}</Text> : null}
                </View>
                {owned.length > 0 ? (
                  <Text style={styles.owned}>{tr('已有 ', 'Owned ')}
                    {owned.map((o) => `${o.name} ${o.n}`).join(' · ')}</Text>
                ) : null}
                <View style={styles.actions}>
                  {finishes.map((finish) => {
                    const price = priceFor(uuid, finish);
                    const name = finishName(finish, uuid);
                    return (
                      <PillButton
                        key={finish}
                        label={`${tr('＋', '+')} ${name}${price != null ? ` ${formatUsd(price)}` : ''}`}
                        accessibilityLabel={tr(
                          `把 ${entry.n} ${prefix} ${number}（${name}）加入庫存`,
                          `Add ${entry.n} ${prefix} ${number} (${name}) to collection`,
                        )}
                        finish={finish}
                        onPress={() => addCardToInventory(refFromIndex(entry, uuid, finish))}
                      />
                    );
                  })}
                </View>
              </View>
            </View>
          );
        })}
        {others > 0 ? (
          <Pressable hitSlop={8} onPress={() => setShowAll(true)} style={styles.more}>
            <Text style={styles.link}>{tr(
                `不是這個版本？顯示其他 ${others} 個版本`,
                `Not this edition? Show ${others} more`,
              )}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      <ToastHost />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingTop: 22, gap: 10, paddingBottom: 96 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 4 },
  name: { color: colors.goldLight, fontFamily: fonts.display, fontSize: 22, lineHeight: 28 },
  muted: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  link: { color: colors.gold, fontSize: 14, marginTop: 6 },
  more: { alignItems: 'center', paddingVertical: 4 },
  row: { ...surface, flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 10 },
  rowSigned: { borderColor: colors.borderStrong, backgroundImage: 'linear-gradient(150deg, rgba(233,203,131,0.16) 0%, rgba(20,19,23,0) 70%)' },
  rowText: { flex: 1, gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  edition: { color: colors.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  tag: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  scanned: { color: colors.gold, fontSize: 11, fontWeight: '700' },
  notice: { ...surface, padding: 12, gap: 4, borderColor: colors.borderStrong },
  noticeTitle: { color: colors.gold, fontSize: 14, fontWeight: '700' },
  noticeBody: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  owned: { color: colors.success, fontSize: 12, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
