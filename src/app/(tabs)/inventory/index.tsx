import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CardThumb, EmptyState, GoldButton, RarityBadge, SectionLabel, Stepper, surface } from '@/components/ui';
import { setQuantity, useInventory, type InventoryItem } from '@/lib/inventory';
import { finishOf, type Finish } from '@/lib/finish';
import { finishPrice, formatUsd, pricesUpdatedAt } from '@/lib/prices';
import { colors, fonts, gradients, radius } from '@/theme';

/** The inventory is split into three tabs: 一般, 閃卡, and 收藏版 (CSR / CUR / CPR, see finish.ts). */
const GROUPS: { key: Finish; title: string; label: string; empty: string }[] = [
  { key: 'normal', title: '一般', label: '一般', empty: '還沒有一般卡' },
  { key: 'foil', title: '閃卡', label: '閃卡', empty: '還沒有閃卡' },
  { key: 'collector', title: '收藏版', label: '收藏版 · CSR / CUR / CPR', empty: '還沒有收藏版（CSR / CUR / CPR）' },
];

const valueOf = (items: InventoryItem[]) =>
  items.reduce((sum, i) => sum + (finishPrice(i.editionUuid, i.foil) ?? 0) * i.quantity, 0);
const countOf = (items: InventoryItem[]) => items.reduce((n, i) => n + i.quantity, 0);

export default function InventoryScreen() {
  const items = useInventory();
  const total = countOf(items);
  const value = valueOf(items);
  const unpriced = items.filter((i) => finishPrice(i.editionUuid, i.foil) == null).length;
  const groups = GROUPS.map((g) => ({ ...g, items: items.filter((i) => finishOf(i) === g.key) }));
  // Opens on the first tab that has cards; after that the choice stays.
  const [picked, setPicked] = useState<Finish>();
  const current = groups.find((g) => g.key === picked) ?? groups.find((g) => g.items.length > 0) ?? groups[0];

  const decrement = (item: InventoryItem) => {
    if (item.quantity > 1) return setQuantity(item.key, item.quantity - 1);
    Alert.alert('移除卡片', `要把「${item.name}」（${item.editionLabel}）從庫存移除嗎？`, [
      { text: '取消', style: 'cancel' },
      { text: '移除', style: 'destructive', onPress: () => setQuantity(item.key, 0) },
    ]);
  };

  const renderItem = (item: InventoryItem) => {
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
          </View>
          {price != null ? <Text style={[styles.price, finish === 'foil' && styles.foil]}>{formatUsd(price)}</Text> : null}
        </View>
        <Stepper
          value={item.quantity}
          onMinus={() => decrement(item)}
          onPlus={() => setQuantity(item.key, item.quantity + 1)}
        />
      </Pressable>
    );
  };

  // A ScrollView (not FlatList) so native tabs and the large title handle insets and scroll edges.
  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      {items.length === 0 ? (
        <EmptyState
          title="庫存是空的"
          body="到「掃描」分頁掃描卡片，或在卡片資料頁點「加入庫存」。"
          action={<GoldButton label="開始掃描" onPress={() => router.navigate('/')} />}
        />
      ) : (
        <>
          <View style={styles.hero}>
            <Text style={styles.heroEyebrow}>COLLECTION VALUE · 估計市值</Text>
            <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatUsd(value)}
            </Text>
            <Text style={styles.heroSub}>
              共 {total} 張 · {new Set(items.map((i) => i.slug)).size} 種卡片
            </Text>
          </View>

          <View style={styles.tabs} accessibilityRole="tablist">
            {groups.map((g) => {
              const active = g.key === current.key;
              return (
                <Pressable
                  key={g.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[styles.tab, active && styles.tabActive]}
                  onPress={() => setPicked(g.key)}>
                  <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{g.title}</Text>
                  <Text style={[styles.tabCount, active && styles.tabLabelActive]}>{countOf(g.items)}</Text>
                </Pressable>
              );
            })}
          </View>

          {current.items.length > 0 ? (
            <>
              <SectionLabel right={<Text style={styles.groupValue}>{formatUsd(valueOf(current.items))}</Text>}>
                {`${current.label} · ${countOf(current.items)} 張`}
              </SectionLabel>
              {current.items.map(renderItem)}
            </>
          ) : (
            <Text style={styles.groupEmpty}>{current.empty}</Text>
          )}

          <Text style={styles.footnote}>
            市值以 TCGplayer 市價估算（美元；閃卡用閃卡價），資料日期{' '}
            {new Date(pricesUpdatedAt).toLocaleDateString('zh-TW')}。
            {unpriced ? `有 ${unpriced} 個版本查不到價格，未計入。` : ''}
          </Text>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 10, paddingBottom: 32 },
  hero: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    backgroundImage: 'linear-gradient(150deg, rgba(233,203,131,0.20) 0%, rgba(233,203,131,0.04) 45%, rgba(20,19,23,0) 100%)',
    paddingVertical: 18,
    paddingHorizontal: 18,
    marginBottom: 6,
    gap: 4,
  },
  heroEyebrow: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  heroValue: { color: colors.goldLight, fontFamily: fonts.display, fontSize: 36, fontVariant: ['tabular-nums'] },
  heroSub: { color: colors.textMuted, fontSize: 13 },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 3,
    gap: 3,
    marginBottom: 4,
  },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: radius.sm + 1 },
  tabActive: { backgroundColor: colors.gold, backgroundImage: gradients.gold },
  tabLabel: { color: colors.textSecondary, fontSize: 15, fontWeight: '600' },
  tabLabelActive: { color: colors.onGold, fontWeight: '700' },
  tabCount: { color: colors.textMuted, fontFamily: fonts.displayMedium, fontSize: 14, fontVariant: ['tabular-nums'] },
  groupEmpty: { color: colors.textMuted, fontSize: 14, textAlign: 'center', marginVertical: 32 },
  row: { ...surface, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, backgroundImage: gradients.surfaceSheen },
  pressed: { opacity: 0.8 },
  rowText: { flex: 1, gap: 3 },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  muted: { color: colors.textMuted, fontSize: 13 },
  price: { color: colors.price, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  foil: { color: colors.foil },
  groupValue: { color: colors.price, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  footnote: { color: colors.textFaint, fontSize: 12, lineHeight: 17, marginTop: 8, marginHorizontal: 4 },
});
