import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { fetchCard, imageUrl, RARITY, type Card, type CardEdition } from '@/lib/api';
import { cardBySlug, previewCard } from '@/lib/card-index';
import { editionRank, finishLabel, finishName, isCollectorRarity, specialNameOf, type Finish } from '@/lib/finish';
import { formatUsd, priceFor, priceOf, tcgplayerUrl, unitPrice, usePrices } from '@/lib/prices';
import { ToastHost } from '@/components/toast';
import { formatDate, tr } from '@/lib/i18n';
import { IconButton, PillButton, RarityBadge, SectionLabel, surface, useCardImage } from '@/components/ui';
import { addCardToInventory, toggleCardWishlist } from '@/lib/collection-actions';
import { cardKey, refFromCard, useInventory, useWishlist } from '@/lib/inventory';
import { colors, fonts, gradients, radius } from '@/theme';

const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export default function CardScreen() {
  const pricesAt = usePrices();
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
  const wishedAs = (editionUuid: string, finish: Finish) => wishlist.some((i) => i.key === cardKey(slug, editionUuid, finish));
  const ownedAs = (editionUuid: string, finish: Finish) =>
    inventory.find((i) => i.key === cardKey(slug, editionUuid, finish))?.quantity ?? 0;
  // 簽卡 share the plain key with 普卡, so these three keys cover every row of an edition.
  const owned = (editionUuid: string) => ownedAs(editionUuid, 'normal') + ownedAs(editionUuid, 'foil') + ownedAs(editionUuid, 'special');
  const wishedAny = (editionUuid: string) => wishedAs(editionUuid, 'normal') || wishedAs(editionUuid, 'foil') || wishedAs(editionUuid, 'special');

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
        <Text style={styles.error}>
          {tr('無法取得卡片資料：', "Couldn't load the card: ")}
          {error}
        </Text>
        <Text style={styles.muted}>{tr('請確認網路連線後再試一次。', 'Check your connection and try again.')}</Text>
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
    [tr('元素', 'Element'), card.elements?.length ? card.elements.map(title).join(' / ') : title(card.element)],
    [
      tr('費用', 'Cost'),
      card.cost_memory != null
        ? tr(`${card.cost_memory}（Memory）`, `${card.cost_memory} (Memory)`)
        : card.cost_reserve != null
          ? tr(`${card.cost_reserve}（Reserve）`, `${card.cost_reserve} (Reserve)`)
          : null,
    ],
    [tr('等級', 'Level'), card.level],
    [tr('生命', 'Life'), card.life],
    [tr('攻擊力', 'Power'), card.power],
    [tr('耐久', 'Durability'), card.durability],
    [tr('速度', 'Speed'), card.speed == null ? null : card.speed === true ? 'Fast' : card.speed === false ? 'Slow' : String(card.speed)],
  ];

  const price = priceOf(ed?.uuid);
  /** CSR / CUR / CPR: one 簽卡 row instead of 普卡 + 閃卡; editions with a special foil add a 特殊閃 row (see finish.ts) */
  const collector = ed ? isCollectorRarity(ed.rarity) : false;
  const special = specialNameOf(ed?.uuid);
  const finishes: Finish[] = collector ? ['collector'] : special ? ['normal', 'foil', 'special'] : ['normal', 'foil'];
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
        {card.classes.length > 0 && <Text style={styles.muted}>{tr('職業：', 'Class: ')}{card.classes.map(title).join(' / ')}</Text>}

        {card.editions.length > 1 ? (
          // Edition picker up front, next to what it changes (image, inventory, price); the full list
          // with set names and illustrators stays at the bottom.
          <View style={styles.pickerSection}>
            <SectionLabel>{tr(`選擇版本 · ${card.editions.length}`, `Choose edition · ${card.editions.length}`)}</SectionLabel>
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
                    accessibilityLabel={`${e.set.prefix} ${e.collector_number} ${code}${signed ? tr(' 簽卡', ' Collector') : ''}`}
                    style={({ pressed }) => [styles.chip, signed && styles.chipSigned, active && styles.chipActive, pressed && styles.pressed]}
                    onPress={() => setSelected(e.uuid)}>
                    <Text style={[styles.chipTitle, active && styles.chipTitleActive]} numberOfLines={1}>
                      {`${signed ? '◆ ' : ''}${e.set.prefix} ${e.collector_number}`}
                      {specialNameOf(e.uuid) ? <Text style={styles.specialText}> ✧</Text> : null}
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
                  {owned(ed.uuid) > 0
                    ? tr(`庫存中：${owned(ed.uuid)} 張`, `${owned(ed.uuid)} in collection`)
                    : tr('尚未加入庫存', 'Not in collection')}
                  {wishedAny(ed.uuid) ? tr(' · 在願望清單', ' · On wishlist') : ''}
                </Text>
              </View>
            </View>
            {finishes.map((finish) => {
              const n = ownedAs(ed.uuid, finish);
              const label = finishName(finish, ed.uuid);
              const wished = wishedAs(ed.uuid, finish);
              const tint = finishText[finish];
              return (
                <View key={finish} style={styles.finishRow}>
                  <Text style={[styles.finishLabel, tint, { flex: 1 }]} numberOfLines={1}>
                    {finishLabel(finish, ed.uuid)}
                    {n > 0 ? <Text style={styles.finishOwned}>{tr(`  庫存 ${n}`, `  ${n} owned`)}</Text> : null}
                  </Text>
                  <IconButton
                    accessibilityLabel={
                      wished
                        ? tr(`${label}移出願望清單`, `Remove ${label} from wishlist`)
                        : tr(`${label}加入願望清單`, `Add ${label} to wishlist`)
                    }
                    onPress={() => toggleCardWishlist(refFromCard(card, ed.uuid, finish))}>
                    <Text style={[styles.heart, wished && (tint ?? styles.heartOn)]}>{wished ? '♥' : '♡'}</Text>
                  </IconButton>
                  {/* Always one more copy (with an undo toast); counts are changed in the inventory. */}
                  <PillButton
                    label={tr('＋ 加入庫存', '+ Collection')}
                    accessibilityLabel={tr(`加入${label}到庫存`, `Add ${label} to collection`)}
                    finish={finish}
                    onPress={() => addCardToInventory(refFromCard(card, ed.uuid, finish))}
                  />
                </View>
              );
            })}
          </View>
        ) : null}

        {ed ? (
          <View style={styles.priceBox}>
            <View style={styles.priceHeader}>
              <Text style={styles.eyebrow}>{tr('TCGPLAYER 市價', 'TCGPLAYER MARKET PRICE')}</Text>
              {price ? (
                <Pressable hitSlop={8} onPress={() => WebBrowser.openBrowserAsync(tcgplayerUrl(price.productId))}>
                  <Text style={styles.link}>{tr('在 TCGplayer 查看 ›', 'View on TCGplayer ›')}</Text>
                </Pressable>
              ) : null}
            </View>
            {price ? (
              <View style={styles.priceRow}>
                {finishes.map((finish) => (
                  <View key={finish} style={styles.priceCell}>
                    <Text style={styles.statLabel} numberOfLines={1}>
                      {finishName(finish, ed.uuid)}
                    </Text>
                    <Text style={[styles.priceValue, finishText[finish], finishes.length > 2 && styles.priceValueSm]}>
                      {formatUsd(priceFor(ed.uuid, finish))}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.muted}>{tr('TCGplayer 上找不到這個版本的價格。', 'No TCGplayer price for this edition.')}</Text>
            )}
            <Text style={styles.priceNote}>
              {tr(`美元 · 資料日期 ${formatDate(new Date(pricesAt))}`, `USD · As of ${formatDate(new Date(pricesAt))}`)}
            </Text>
          </View>
        ) : null}

        {!full ? (
          <View style={styles.loadingRow}>
            {error ? (
              <Text style={styles.muted}>
                {tr('無法取得效果與能力值：', "Couldn't load effect and stats: ")}
                {error}
              </Text>
            ) : (
              <>
                <ActivityIndicator color={colors.gold} size="small" />
                <Text style={styles.muted}>{tr('載入效果與能力值…', 'Loading effect and stats…')}</Text>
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
            <SectionLabel>{tr('效果', 'Effect')}</SectionLabel>
            <Text style={styles.body}>{effect}</Text>
          </View>
        ) : null}

        {flavor ? <Text style={styles.flavor}>{flavor}</Text> : null}

        <View style={styles.section}>
          <SectionLabel>{tr(`版本資訊 · ${card.editions.length}`, `Editions · ${card.editions.length}`)}</SectionLabel>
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
                    {e.uuid === edition ? tr('  ·  掃描到的版本', '  ·  Scanned edition') : ''}
                  </Text>
                  {e.set.name ? (
                    <Text style={styles.muted} numberOfLines={1}>
                      {e.set.name}
                      {e.illustrator ? tr(`  ·  繪師 ${e.illustrator}`, `  ·  Illustrator: ${e.illustrator}`) : ''}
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

        <Text style={styles.source}>
          {tr(
            '卡片資料：Grand Archive 官方資料庫 index.gatcg.com\n價格：TCGplayer（經 tcgcsv.com）',
            'Card data: official Grand Archive database, index.gatcg.com\nPrices: TCGplayer (via tcgcsv.com)',
          )}
        </Text>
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
  specialText: { color: colors.special },
  collectorText: { color: colors.goldLight },
  priceValueSm: { fontSize: 18 },
  inventoryTitle: { color: colors.text, fontFamily: fonts.displayMedium, fontSize: 17, letterSpacing: 1 },
  heart: { color: colors.textSecondary, fontSize: 17, lineHeight: 20 },
  heartOn: { color: colors.gold },
  finishOwned: { color: colors.success, fontSize: 13, fontWeight: '600' },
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

/** Text colour of each finish (普卡 keeps the default). */
const finishText: Record<Finish, TextStyle | undefined> = {
  normal: undefined,
  foil: styles.foilText,
  special: styles.specialText,
  collector: styles.collectorText,
};
