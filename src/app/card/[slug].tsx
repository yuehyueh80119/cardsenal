import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { fetchCard, imageUrl, RARITY, type Card, type CardEdition } from '@/lib/api';
import { formatUsd, priceOf, pricesUpdatedAt, tcgplayerUrl, unitPrice } from '@/lib/prices';
import { FOIL_COLOR } from '@/components/finish-toggle';
import { addToInventory, cardKey, refFromCard, setQuantity, toggleWishlist, useInventory, useWishlist } from '@/lib/inventory';

const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export default function CardScreen() {
  const { slug, edition } = useLocalSearchParams<{ slug: string; edition?: string }>();
  const [card, setCard] = useState<Card | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | undefined>(edition || undefined);
  const inventory = useInventory();
  const wishlist = useWishlist();
  const wishedAs = (editionUuid: string, foil: boolean) => wishlist.some((i) => i.key === cardKey(slug, editionUuid, foil));
  const ownedAs = (editionUuid: string, foil: boolean) =>
    inventory.find((i) => i.key === cardKey(slug, editionUuid, foil))?.quantity ?? 0;
  const owned = (editionUuid: string) => ownedAs(editionUuid, false) + ownedAs(editionUuid, true);

  useEffect(() => {
    let alive = true;
    fetchCard(slug)
      .then((c) => alive && setCard(c))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [slug]);

  if (error) {
    return (
      <View style={[styles.fill, styles.center]}>
        <Text style={styles.error}>無法取得卡片資料：{error}</Text>
        <Text style={styles.muted}>請確認網路連線後再試一次。</Text>
      </View>
    );
  }
  if (!card) {
    return (
      <View style={[styles.fill, styles.center]}>
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  const ed: CardEdition | undefined =
    card.editions.find((e) => e.uuid === selected) ??
    card.editions.find((e) => e.uuid === card.default_edition) ??
    card.editions[0];

  const stats: [string, string | number | null][] = [
    ['元素', card.elements?.length ? card.elements.map(title).join(' / ') : title(card.element)],
    ['費用', card.cost_memory != null ? `${card.cost_memory}（Memory）` : card.cost_reserve != null ? `${card.cost_reserve}（Reserve）` : null],
    ['等級', card.level],
    ['生命', card.life],
    ['攻擊力', card.power],
    ['耐久', card.durability],
    ['速度', card.speed == null ? null : card.speed === true ? 'Fast' : card.speed === false ? 'Slow' : String(card.speed)],
  ];

  const price = priceOf(ed?.uuid);
  const effect = ed?.effect_raw ?? card.effect_raw;
  const flavor = ed?.flavor ?? card.flavor;

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <Stack.Screen options={{ title: card.name }} />

      {ed && <Image source={imageUrl(ed.image)} style={styles.image} contentFit="contain" transition={150} />}

      <Text style={styles.name}>{card.name}</Text>
      <Text style={styles.typeLine}>
        {[card.types.map(title).join(' '), card.subtypes.map(title).join(' ')].filter(Boolean).join(' — ')}
      </Text>
      {card.classes.length > 0 && <Text style={styles.muted}>職業：{card.classes.map(title).join(' / ')}</Text>}

      {ed ? (
        <View style={styles.inventoryBox}>
          <View style={styles.boxHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inventoryTitle}>{`${ed.set.prefix} ${ed.collector_number}`}</Text>
              <Text style={styles.muted}>
                {owned(ed.uuid) > 0 ? `庫存中：${owned(ed.uuid)} 張` : '尚未加入庫存'}
                {wishedAs(ed.uuid, false) || wishedAs(ed.uuid, true) ? ' · 在願望清單' : ''}
              </Text>
            </View>
          </View>
          {[false, true].map((foil) => {
            const n = ownedAs(ed.uuid, foil);
            const label = foil ? '閃卡' : '一般';
            return (
              <View key={label} style={styles.finishRow}>
                <Text style={[styles.finishLabel, foil && styles.foilText, { flex: 1 }]}>{foil ? '✦ 閃卡' : '一般'}</Text>
                <Pressable
                  accessibilityLabel={`${label}${wishedAs(ed.uuid, foil) ? '移出' : '加入'}願望清單`}
                  hitSlop={6}
                  style={styles.heartButton}
                  onPress={() => toggleWishlist(refFromCard(card, ed.uuid, foil))}>
                  <Text style={[styles.heart, wishedAs(ed.uuid, foil) && (foil ? styles.foilText : styles.heartOn)]}>
                    {wishedAs(ed.uuid, foil) ? '♥' : '♡'}
                  </Text>
                </Pressable>
                {n > 0 ? (
                  <View style={styles.stepper}>
                    <Pressable
                      accessibilityLabel={`${label}減少一張`}
                      hitSlop={8}
                      style={styles.stepButton}
                      onPress={() => setQuantity(cardKey(card.slug, ed.uuid, foil), n - 1)}>
                      <Text style={styles.stepText}>−</Text>
                    </Pressable>
                    <Text style={styles.qty}>{n}</Text>
                    <Pressable
                      accessibilityLabel={`${label}增加一張`}
                      hitSlop={8}
                      style={styles.stepButton}
                      onPress={() => addToInventory(refFromCard(card, ed.uuid, foil))}>
                      <Text style={styles.stepText}>+</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    accessibilityLabel={`加入${label}到庫存`}
                    style={[styles.addButton, foil && styles.addButtonFoil]}
                    onPress={() => addToInventory(refFromCard(card, ed.uuid, foil))}>
                    <Text style={styles.addButtonText}>＋ 加入庫存</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      ) : null}

      {ed ? (
        <View style={styles.priceBox}>
          <View style={styles.priceHeader}>
            <Text style={styles.priceTitle}>TCGplayer 市價</Text>
            {price ? (
              <Pressable hitSlop={8} onPress={() => WebBrowser.openBrowserAsync(tcgplayerUrl(price.productId))}>
                <Text style={styles.link}>在 TCGplayer 查看 ›</Text>
              </Pressable>
            ) : null}
          </View>
          {price ? (
            <View style={styles.priceRow}>
              <View style={styles.priceCell}>
                <Text style={styles.statLabel}>一般</Text>
                <Text style={styles.priceValue}>{formatUsd(price.normal)}</Text>
              </View>
              <View style={styles.priceCell}>
                <Text style={styles.statLabel}>閃卡</Text>
                <Text style={styles.priceValue}>{formatUsd(price.foil)}</Text>
              </View>
            </View>
          ) : (
            <Text style={styles.muted}>TCGplayer 上找不到這個版本的價格。</Text>
          )}
          <Text style={styles.priceNote}>美元 · 資料日期 {new Date(pricesUpdatedAt).toLocaleDateString('zh-TW')}</Text>
        </View>
      ) : null}

      <View style={styles.stats}>
        {stats
          .filter(([, v]) => v !== null && v !== undefined && v !== '')
          .map(([k, v]) => (
            <View key={k} style={styles.stat}>
              <Text style={styles.statLabel}>{k}</Text>
              <Text style={styles.statValue}>{v}</Text>
            </View>
          ))}
      </View>

      {effect ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>效果</Text>
          <Text style={styles.body}>{effect}</Text>
        </View>
      ) : null}

      {flavor ? <Text style={styles.flavor}>{flavor}</Text> : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>版本（{card.editions.length}）</Text>
        {card.editions.map((e) => {
          const r = RARITY[e.rarity];
          const active = e.uuid === ed?.uuid;
          return (
            <Pressable key={e.uuid} style={[styles.edition, active && styles.editionActive]} onPress={() => setSelected(e.uuid)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.editionTitle}>
                  {e.set.prefix} {e.collector_number}
                  {e.uuid === edition ? '  ·  掃描到的版本' : ''}
                </Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {e.set.name}
                  {e.illustrator ? `  ·  繪師 ${e.illustrator}` : ''}
                </Text>
              </View>
              {owned(e.uuid) > 0 ? <Text style={styles.ownedBadge}>×{owned(e.uuid)}</Text> : null}
              {unitPrice(e.uuid) != null ? <Text style={styles.editionPrice}>{formatUsd(unitPrice(e.uuid))}</Text> : null}
              <Text style={styles.rarity}>{r ? r.code : e.rarity}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.source}>卡片資料：Grand Archive 官方資料庫 index.gatcg.com{'\n'}價格：TCGplayer（經 tcgcsv.com）</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  image: { width: '100%', aspectRatio: 63 / 88, borderRadius: 12, backgroundColor: '#111' },
  name: { color: '#fff', fontSize: 24, fontWeight: '700', marginTop: 6 },
  typeLine: { color: '#e0e0e0', fontSize: 15 },
  muted: { color: '#8a8f98', fontSize: 13 },
  error: { color: '#ff8a80', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { backgroundColor: '#1c1c1f', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, minWidth: 72 },
  statLabel: { color: '#8a8f98', fontSize: 12 },
  statValue: { color: '#fff', fontSize: 16, fontWeight: '600' },
  section: { gap: 6, marginTop: 6 },
  sectionTitle: { color: '#fff', fontSize: 17, fontWeight: '700' },
  body: { color: '#e6e6e6', fontSize: 15, lineHeight: 22 },
  flavor: { color: '#a0a4ab', fontSize: 14, fontStyle: 'italic' },
  edition: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#141416', borderRadius: 10, padding: 10, gap: 10 },
  editionActive: { borderWidth: 1, borderColor: '#ffd700' },
  editionTitle: { color: '#fff', fontSize: 15, fontWeight: '600' },
  rarity: { color: '#ffd700', fontSize: 14, fontWeight: '700' },
  inventoryBox: { gap: 10, backgroundColor: '#1c1c1f', borderRadius: 12, padding: 12 },
  boxHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  finishRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  finishLabel: { color: '#fff', fontSize: 15, fontWeight: '600' },
  foilText: { color: FOIL_COLOR },
  addButtonFoil: { backgroundColor: FOIL_COLOR },
  inventoryTitle: { color: '#fff', fontSize: 15, fontWeight: '600' },
  addButton: { backgroundColor: '#208AEF', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  addButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#2a2a2e', alignItems: 'center', justifyContent: 'center' },
  stepText: { color: '#fff', fontSize: 18, fontWeight: '600', lineHeight: 20 },
  qty: { color: '#fff', fontSize: 16, fontWeight: '700', minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
  heartButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2a2a2e' },
  heart: { color: '#ddd', fontSize: 19, lineHeight: 22 },
  heartOn: { color: '#ff5c8a' },
  ownedBadge: { color: '#7cd992', fontSize: 13, fontWeight: '700' },
  priceBox: { backgroundColor: '#1c1c1f', borderRadius: 12, padding: 12, gap: 8 },
  priceHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  priceTitle: { color: '#fff', fontSize: 15, fontWeight: '600' },
  priceRow: { flexDirection: 'row', gap: 8 },
  priceCell: { flex: 1, backgroundColor: '#141416', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  priceValue: { color: '#7cd992', fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  priceNote: { color: '#6b6f76', fontSize: 12 },
  link: { color: '#7cc4ff', fontSize: 14 },
  editionPrice: { color: '#7cd992', fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  source: { color: '#555', fontSize: 12, marginTop: 16, textAlign: 'center' },
});
