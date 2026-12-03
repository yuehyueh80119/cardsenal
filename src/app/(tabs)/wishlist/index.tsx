import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ToastHost } from '@/components/toast';
import { CardThumb, EmptyState, GoldButton, IconButton, PillButton, RarityBadge, SectionLabel, surface } from '@/components/ui';
import { moveWishlistCardToInventory, removeCardsFromWishlist } from '@/lib/collection-actions';
import { finishOf, FINISH_NAME } from '@/lib/finish';
import { useInventory, useWishlist } from '@/lib/inventory';
import { finishPrice, formatUsd } from '@/lib/prices';
import { colors, fonts, gradients } from '@/theme';

export default function WishlistScreen() {
  const items = useWishlist();
  const inventory = useInventory();
  const ownedOf = (key: string) => inventory.find((i) => i.key === key)?.quantity ?? 0;
  const cost = items.reduce((sum, i) => sum + (finishPrice(i.editionUuid, i.foil) ?? 0), 0);

  return (
    <>
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        {items.length === 0 ? (
          <EmptyState
            title="願望清單是空的"
            body="在「資料庫」或卡片資料頁點 ♡，把想要的卡片加進來。"
            action={<GoldButton label="瀏覽資料庫" onPress={() => router.navigate('/database')} />}
          />
        ) : (
          <>
            <View style={styles.summary}>
              <View>
                <Text style={styles.summaryEyebrow}>WISHLIST · 想要</Text>
                <View style={styles.countRow}>
                  <Text style={styles.summaryCount}>{items.length}</Text>
                  <Text style={styles.summaryUnit}>張卡片</Text>
                </View>
              </View>
              <View style={styles.summaryRight}>
                <Text style={styles.summaryEyebrow}>全部買齊約</Text>
                <Text style={styles.summaryCost}>{formatUsd(cost)}</Text>
              </View>
            </View>

            <SectionLabel>想要的卡片</SectionLabel>

            {items.map((item) => {
              const owned = ownedOf(item.key);
              const price = finishPrice(item.editionUuid, item.foil);
              const finish = finishOf(item);
              return (
                <Pressable
                  key={item.key}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                  onPress={() => router.push({ pathname: '/card/[slug]', params: { slug: item.slug, edition: item.editionUuid } })}>
                  <CardThumb image={item.image} foil={finish === 'foil'} collector={finish === 'collector'} />
                  <View style={styles.rowText}>
                    <Text style={styles.name} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View style={styles.metaRow}>
                      <Text style={styles.muted}>{item.editionLabel}</Text>
                      <RarityBadge code={item.rarity} />
                      {price != null ? <Text style={[styles.price, finish === 'foil' && styles.foil]}>{formatUsd(price)}</Text> : null}
                    </View>
                    {owned > 0 ? <Text style={styles.owned}>庫存已有 {owned} 張</Text> : null}
                  </View>
                  <PillButton
                    label="已取得"
                    accessibilityLabel={`已取得 ${item.name}${finish === 'normal' ? '' : `（${FINISH_NAME[finish]}）`}，移到庫存`}
                    foil={finish === 'foil'}
                    onPress={() => moveWishlistCardToInventory(item.key)}
                  />
                  <IconButton size={30} accessibilityLabel={`把 ${item.name} 移出願望清單`} onPress={() => removeCardsFromWishlist([item.key])}>
                    <Text style={styles.removeText}>✕</Text>
                  </IconButton>
                </Pressable>
              );
            })}
            <Text style={styles.hint}>「已取得」會把卡片加入庫存並從願望清單移除。</Text>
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
  owned: { color: colors.success, fontSize: 12, fontWeight: '600' },
  removeText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  hint: { color: colors.textFaint, fontSize: 12, marginTop: 8, textAlign: 'center' },
});
