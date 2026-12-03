import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { fetchCard, imageUrl, RARITY, type Card, type CardEdition } from '@/lib/api';
import { cardBySlug, previewCard } from '@/lib/card-index';
import { editionRank, FINISH_LABEL, FINISH_NAME, isCollectorRarity, type Finish } from '@/lib/finish';
import { formatUsd, priceOf, pricesUpdatedAt, tcgplayerUrl, unitPrice } from '@/lib/prices';
import { ToastHost } from '@/components/toast';
import { IconButton, PillButton, RarityBadge, SectionLabel, Stepper, surface, useCardImage } from '@/components/ui';
import { addCardToInventory, toggleCardWishlist } from '@/lib/collection-actions';
import { addToInventory, cardKey, refFromCard, setQuantity, useInventory, useWishlist } from '@/lib/inventory';
import { colors, fonts, gradients, radius } from '@/theme';

const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export default function CardScreen() {
  const { slug, edition } = useLocalSearchParams<{ slug: string; edition?: string }>();
  /** full data from the official API; until it arrives the page shows what the built-in index knows */
  const [full, setFull] = useState<Card | null>(null);
  const preview = useMemo(() => {
    const entry = cardBySlug.get(slug);
    return entry ? previewCard(entry) : null;
  }, [slug]);
  const card = full ?? preview;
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
      .then((c) => alive && setFull(c))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [slug]);

  if (error && !card) {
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
        <ActivityIndicator color={colors.gold} />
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
  /** CSR / CUR / CPR: one 簽卡 row instead of 一般 + 閃卡 (see finish.ts) */
  const collector = ed ? isCollectorRarity(ed.rarity) : false;
  const finishes: Finish[] = collector ? ['collector'] : ['normal', 'foil'];
  const rank = (e: CardEdition) => editionRank(e.uuid === card.default_edition, e.rarity);
  const pickerEditions = [...card.editions].sort((x, y) => rank(x) - rank(y));
  const effect = ed?.effect_raw ?? card.effect_raw;
  const flavor = ed?.flavor ?? card.flavor;

  return (
    <>
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <Stack.Screen options={{ title: card.name }} />

        {ed && (
          <View style={styles.imageFrame}>
            <CardArt image={ed.image} />
          </View>
        )}

        <Text style={styles.name}>{card.name}</Text>
        <Text style={styles.typeLine}>
          {[card.types.map(title).join(' '), card.subtypes.map(title).join(' ')].filter(Boolean).join(' — ')}
        </Text>
        {card.classes.length > 0 && <Text style={styles.muted}>職業：{card.classes.map(title).join(' / ')}</Text>}

        {card.editions.length > 1 ? (
          // Edition picker up front, next to what it changes (image, inventory, price); the full list
          // with set names and illustrators stays at the bottom.
          <View style={styles.pickerSection}>
            <SectionLabel>{`選擇版本 · ${card.editions.length}`}</SectionLabel>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.picker}
              contentContainerStyle={styles.pickerContent}>
              {pickerEditions.map((e) => {
                const code = RARITY[e.rarity]?.code ?? String(e.rarity);
                const active = e.uuid === ed?.uuid;
                const signed = isCollectorRarity(e.rarity);
                const p = unitPrice(e.uuid);
                return (
                  <Pressable
                    key={e.uuid}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${e.set.prefix} ${e.collector_number} ${code}${signed ? ' 簽卡' : ''}`}
                    style={({ pressed }) => [styles.chip, signed && styles.chipSigned, active && styles.chipActive, pressed && styles.pressed]}
                    onPress={() => setSelected(e.uuid)}>
                    <Text style={[styles.chipTitle, active && styles.chipTitleActive]} numberOfLines={1}>
                      {`${signed ? '◆ ' : ''}${e.set.prefix} ${e.collector_number}`}
                    </Text>
                    <View style={styles.chipMeta}>
                      <RarityBadge code={code} />
                      {p != null ? <Text style={[styles.editionPrice, active && styles.chipTitleActive]}>{formatUsd(p)}</Text> : null}
                      {owned(e.uuid) > 0 ? <Text style={[styles.ownedBadge, active && styles.chipTitleActive]}>×{owned(e.uuid)}</Text> : null}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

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
            {finishes.map((finish) => {
              const foil = finish === 'foil';
              const n = ownedAs(ed.uuid, foil);
              const label = FINISH_NAME[finish];
              return (
                <View key={finish} style={styles.finishRow}>
                  <Text style={[styles.finishLabel, foil && styles.foilText, collector && styles.collectorText, { flex: 1 }]}>
                    {FINISH_LABEL[finish]}
                  </Text>
                  <IconButton
                    accessibilityLabel={`${label}${wishedAs(ed.uuid, foil) ? '移出' : '加入'}願望清單`}
                    onPress={() => toggleCardWishlist(refFromCard(card, ed.uuid, foil))}>
                    <Text style={[styles.heart, wishedAs(ed.uuid, foil) && (foil ? styles.foilText : styles.heartOn)]}>
                      {wishedAs(ed.uuid, foil) ? '♥' : '♡'}
                    </Text>
                  </IconButton>
                  {n > 0 ? (
                    <Stepper
                      label={label}
                      value={n}
                      onMinus={() => setQuantity(cardKey(card.slug, ed.uuid, foil), n - 1)}
                      onPlus={() => addToInventory(refFromCard(card, ed.uuid, foil))}
                    />
                  ) : (
                    <PillButton
                      label="＋ 加入庫存"
                      accessibilityLabel={`加入${label}到庫存`}
                      foil={foil}
                      onPress={() => addCardToInventory(refFromCard(card, ed.uuid, foil))}
                    />
                  )}
                </View>
              );
            })}
          </View>
        ) : null}

        {ed ? (
          <View style={styles.priceBox}>
            <View style={styles.priceHeader}>
              <Text style={styles.eyebrow}>TCGPLAYER 市價</Text>
              {price ? (
                <Pressable hitSlop={8} onPress={() => WebBrowser.openBrowserAsync(tcgplayerUrl(price.productId))}>
                  <Text style={styles.link}>在 TCGplayer 查看 ›</Text>
                </Pressable>
              ) : null}
            </View>
            {price && collector ? (
              <View style={styles.priceRow}>
                <View style={styles.priceCell}>
                  <Text style={styles.statLabel}>簽卡</Text>
                  <Text style={[styles.priceValue, styles.collectorText]}>{formatUsd(unitPrice(ed.uuid))}</Text>
                </View>
              </View>
            ) : price ? (
              <View style={styles.priceRow}>
                <View style={styles.priceCell}>
                  <Text style={styles.statLabel}>一般</Text>
                  <Text style={styles.priceValue}>{formatUsd(price.normal)}</Text>
                </View>
                <View style={styles.priceCell}>
                  <Text style={styles.statLabel}>閃卡</Text>
                  <Text style={[styles.priceValue, styles.foilText]}>{formatUsd(price.foil)}</Text>
                </View>
              </View>
            ) : (
              <Text style={styles.muted}>TCGplayer 上找不到這個版本的價格。</Text>
            )}
            <Text style={styles.priceNote}>美元 · 資料日期 {new Date(pricesUpdatedAt).toLocaleDateString('zh-TW')}</Text>
          </View>
        ) : null}

        {!full ? (
          <View style={styles.loadingRow}>
            {error ? (
              <Text style={styles.muted}>無法取得效果與能力值：{error}</Text>
            ) : (
              <>
                <ActivityIndicator color={colors.gold} size="small" />
                <Text style={styles.muted}>載入效果與能力值…</Text>
              </>
            )}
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
            <SectionLabel>效果</SectionLabel>
            <Text style={styles.body}>{effect}</Text>
          </View>
        ) : null}

        {flavor ? <Text style={styles.flavor}>{flavor}</Text> : null}

        <View style={styles.section}>
          <SectionLabel>{`版本資訊 · ${card.editions.length}`}</SectionLabel>
          {card.editions.map((e) => {
            const r = RARITY[e.rarity];
            const active = e.uuid === ed?.uuid;
            return (
              <Pressable
                key={e.uuid}
                style={({ pressed }) => [styles.edition, active && styles.editionActive, pressed && styles.pressed]}
                onPress={() => setSelected(e.uuid)}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.editionTitle}>
                    {e.set.prefix} {e.collector_number}
                    {e.uuid === edition ? '  ·  掃描到的版本' : ''}
                  </Text>
                  {e.set.name ? (
                    <Text style={styles.muted} numberOfLines={1}>
                      {e.set.name}
                      {e.illustrator ? `  ·  繪師 ${e.illustrator}` : ''}
                    </Text>
                  ) : null}
                </View>
                {owned(e.uuid) > 0 ? <Text style={styles.ownedBadge}>×{owned(e.uuid)}</Text> : null}
                {unitPrice(e.uuid) != null ? <Text style={styles.editionPrice}>{formatUsd(unitPrice(e.uuid))}</Text> : null}
                <RarityBadge code={r ? r.code : String(e.rarity)} />
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.source}>卡片資料：Grand Archive 官方資料庫 index.gatcg.com{'\n'}價格：TCGplayer（經 tcgcsv.com）</Text>
      </ScrollView>
      <ToastHost />
    </>
  );
}

/** The full card image; the list thumbnail (usually already cached) shows while it loads. */
function CardArt({ image }: { image: string }) {
  const { uri, onError } = useCardImage(image, 'full');
  return (
    <Image
      source={uri}
      placeholder={imageUrl(image, 'thumb')}
      placeholderContentFit="contain"
      onError={onError}
      style={styles.image}
      contentFit="contain"
      transition={150}
      priority="high"
      cachePolicy="memory-disk"
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  imageFrame: {
    borderRadius: 14,
    marginHorizontal: 12,
    marginTop: 4,
    marginBottom: 6,
    boxShadow: '0 10px 40px rgba(233,203,131,0.22)',
  },
  image: { width: '100%', aspectRatio: 63 / 88, borderRadius: 14, backgroundColor: colors.surface },
  name: { color: colors.goldLight, fontFamily: fonts.display, fontSize: 26, lineHeight: 34, marginTop: 6 },
  typeLine: { color: colors.textSecondary, fontSize: 15, letterSpacing: 0.3 },
  muted: { color: colors.textMuted, fontSize: 13 },
  error: { color: colors.danger, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  eyebrow: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { ...surface, paddingVertical: 8, paddingHorizontal: 12, minWidth: 74, gap: 2 },
  statLabel: { color: colors.gold, fontSize: 11, fontWeight: '600', letterSpacing: 1, opacity: 0.85 },
  statValue: { color: colors.text, fontSize: 16, fontWeight: '700' },
  section: { gap: 8, marginTop: 8 },
  body: { color: colors.text, fontSize: 15, lineHeight: 23, opacity: 0.92 },
  flavor: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    fontStyle: 'italic',
    borderLeftWidth: 2,
    borderLeftColor: colors.borderStrong,
    paddingLeft: 12,
    marginTop: 4,
  },
  edition: { ...surface, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10 },
  editionActive: { borderColor: colors.gold, borderWidth: 1, backgroundImage: gradients.surfaceSheen },
  pressed: { opacity: 0.8 },
  editionTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  inventoryBox: {
    ...surface,
    gap: 10,
    padding: 14,
    borderColor: colors.borderStrong,
    backgroundImage: 'linear-gradient(150deg, rgba(233,203,131,0.14) 0%, rgba(20,19,23,0) 60%)',
  },
  boxHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  finishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 40,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  finishLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
  foilText: { color: colors.foil },
  collectorText: { color: colors.goldLight },
  inventoryTitle: { color: colors.text, fontFamily: fonts.displayMedium, fontSize: 17, letterSpacing: 1 },
  heart: { color: colors.textSecondary, fontSize: 17, lineHeight: 20 },
  heartOn: { color: colors.gold },
  ownedBadge: { color: colors.success, fontSize: 13, fontWeight: '700' },
  priceBox: { ...surface, padding: 14, gap: 10 },
  priceHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  priceRow: { flexDirection: 'row', gap: 8 },
  priceCell: {
    flex: 1,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.sm,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  priceValue: { color: colors.price, fontFamily: fonts.displayMedium, fontSize: 22, fontVariant: ['tabular-nums'] },
  priceNote: { color: colors.textFaint, fontSize: 12 },
  link: { color: colors.gold, fontSize: 14 },
  editionPrice: { color: colors.price, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pickerSection: { gap: 8, marginTop: 4 },
  picker: { marginHorizontal: -16 },
  pickerContent: { gap: 8, paddingHorizontal: 16 },
  chip: { ...surface, paddingVertical: 8, paddingHorizontal: 12, gap: 5, minWidth: 104 },
  chipSigned: { borderColor: colors.borderStrong, backgroundImage: 'linear-gradient(150deg, rgba(233,203,131,0.16) 0%, rgba(20,19,23,0) 70%)' },
  chipActive: { borderColor: colors.gold, borderWidth: 1.5, backgroundImage: 'linear-gradient(150deg, rgba(233,203,131,0.32) 0%, rgba(233,203,131,0.08) 100%)' },
  chipTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  chipTitleActive: { color: colors.goldLight },
  chipMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  source: { color: colors.textFaint, fontSize: 12, marginTop: 16, textAlign: 'center', lineHeight: 18 },
});
