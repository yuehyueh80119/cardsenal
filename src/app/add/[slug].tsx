// "＋ 庫存" for a card with several editions (from the 資料庫 list): a sheet listing every edition
// with its finishes and prices, so the right one can be added without opening the card page.

import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ToastHost } from '@/components/toast';
import { CardThumb, PillButton, RarityBadge, surface } from '@/components/ui';
import { RARITY } from '@/lib/api';
import { cardBySlug } from '@/lib/card-index';
import { addCardToInventory } from '@/lib/collection-actions';
import { editionRank, FINISH_NAME, isCollectorRarity, type Finish } from '@/lib/finish';
import { cardKey, refFromIndex, useInventory } from '@/lib/inventory';
import { finishPrice, formatUsd } from '@/lib/prices';
import { colors, fonts } from '@/theme';

export default function AddEditionSheet() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const entry = cardBySlug.get(slug);
  const inventory = useInventory();
  const ownedAs = (uuid: string, foil: boolean) => inventory.find((i) => i.key === cardKey(slug, uuid, foil))?.quantity ?? 0;

  if (!entry) {
    return (
      <View style={styles.fill}>
        <Text style={styles.muted}>找不到這張卡片</Text>
      </View>
    );
  }

  const editions = [...entry.e].sort((x, y) => editionRank(x[2] === entry.d, x[3]) - editionRank(y[2] === entry.d, y[3]));

  // collapsable={false}: a form sheet expects one container here, not the scroll view and toast side by side.
  return (
    <View style={styles.fill} collapsable={false}>
      <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={2}>
              {entry.n}
            </Text>
            <Text style={styles.muted}>{`選擇版本加入庫存 · ${editions.length} 個版本`}</Text>
          </View>
          <Pressable
            hitSlop={8}
            onPress={() => {
              router.back();
              router.push({ pathname: '/card/[slug]', params: { slug } });
            }}>
            <Text style={styles.link}>卡片資料 ›</Text>
          </Pressable>
        </View>

        {editions.map(([prefix, number, uuid, rarity, foilOnly]) => {
          const code = RARITY[rarity]?.code ?? String(rarity);
          const signed = isCollectorRarity(rarity);
          // 簽卡 have one finish; foil-only prints have no 一般.
          const finishes: Finish[] = signed ? ['collector'] : foilOnly ? ['foil'] : ['normal', 'foil'];
          const owned = ownedAs(uuid, false) + ownedAs(uuid, true);
          return (
            <View key={uuid} style={[styles.row, signed && styles.rowSigned]}>
              <CardThumb image={`/cards/images/${uuid}.jpg`} width={44} collector={signed} recyclingKey={uuid} />
              <View style={styles.rowText}>
                <View style={styles.titleRow}>
                  <Text style={styles.edition} numberOfLines={1}>
                    {`${signed ? '◆ ' : ''}${prefix} ${number}`}
                  </Text>
                  <RarityBadge code={code} />
                  {uuid === entry.d ? <Text style={styles.tag}>預設</Text> : null}
                </View>
                {owned > 0 ? <Text style={styles.owned}>{`已有 ${owned} 張`}</Text> : null}
                <View style={styles.actions}>
                  {finishes.map((finish) => {
                    const foil = finish === 'foil';
                    const price = finishPrice(uuid, foil);
                    return (
                      <PillButton
                        key={finish}
                        label={`＋ ${FINISH_NAME[finish]}${price != null ? ` ${formatUsd(price)}` : ''}`}
                        accessibilityLabel={`把 ${entry.n} ${prefix} ${number}（${FINISH_NAME[finish]}）加入庫存`}
                        foil={foil}
                        onPress={() => addCardToInventory(refFromIndex(entry, uuid, foil))}
                      />
                    );
                  })}
                </View>
              </View>
            </View>
          );
        })}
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
  row: { ...surface, flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 10 },
  rowSigned: { borderColor: colors.borderStrong, backgroundImage: 'linear-gradient(150deg, rgba(233,203,131,0.16) 0%, rgba(20,19,23,0) 70%)' },
  rowText: { flex: 1, gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  edition: { color: colors.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  tag: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  owned: { color: colors.success, fontSize: 12, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
