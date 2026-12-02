import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { imageUrl } from '@/lib/api';
import { setQuantity, useInventory, type InventoryItem } from '@/lib/inventory';
import { FOIL_COLOR } from '@/components/finish-toggle';
import { finishPrice, formatUsd, pricesUpdatedAt } from '@/lib/prices';

export default function InventoryScreen() {
  const items = useInventory();
  const total = items.reduce((n, i) => n + i.quantity, 0);
  const value = items.reduce((sum, i) => sum + (finishPrice(i.editionUuid, i.foil) ?? 0) * i.quantity, 0);
  const unpriced = items.filter((i) => finishPrice(i.editionUuid, i.foil) == null).length;

  const decrement = (item: InventoryItem) => {
    if (item.quantity > 1) return setQuantity(item.key, item.quantity - 1);
    Alert.alert('移除卡片', `要把「${item.name}」（${item.editionLabel}）從庫存移除嗎？`, [
      { text: '取消', style: 'cancel' },
      { text: '移除', style: 'destructive', onPress: () => setQuantity(item.key, 0) },
    ]);
  };

  // A ScrollView (not FlatList) so native tabs and the large title handle insets and scroll edges.
  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      {items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>庫存是空的</Text>
          <Text style={styles.muted}>到「掃描」分頁掃描卡片，或在卡片資料頁點「加入庫存」。</Text>
          <Pressable style={styles.primaryButton} onPress={() => router.navigate('/')}>
            <Text style={styles.primaryButtonText}>開始掃描</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.summary}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{total}</Text>
              <Text style={styles.statLabel}>張卡片</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{new Set(items.map((i) => i.slug)).size}</Text>
              <Text style={styles.statLabel}>種卡片</Text>
            </View>
            <View style={styles.stat}>
              <Text style={[styles.statValue, styles.price]} numberOfLines={1} adjustsFontSizeToFit>
                {formatUsd(value)}
              </Text>
              <Text style={styles.statLabel}>估計市值</Text>
            </View>
          </View>

          {items.map((item) => (
            <Pressable
              key={item.key}
              style={styles.row}
              onPress={() => router.push({ pathname: '/card/[slug]', params: { slug: item.slug, edition: item.editionUuid } })}>
              <View>
                <Image source={imageUrl(item.image)} style={styles.thumb} contentFit="cover" />
                {item.foil ? (
                  <View style={styles.foilBadge} accessibilityLabel="閃卡">
                    <Text style={styles.foilBadgeText}>閃</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.rowText}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {item.editionLabel} · <Text style={styles.rarity}>{item.rarity}</Text>
                  {finishPrice(item.editionUuid, item.foil) != null ? (
                    <Text style={item.foil ? styles.foil : styles.price}> · {formatUsd(finishPrice(item.editionUuid, item.foil))}</Text>
                  ) : null}
                </Text>
              </View>
              <View style={styles.stepper}>
                <Pressable accessibilityLabel="減少一張" hitSlop={8} style={styles.stepButton} onPress={() => decrement(item)}>
                  <Text style={styles.stepText}>−</Text>
                </Pressable>
                <Text style={styles.qty}>{item.quantity}</Text>
                <Pressable
                  accessibilityLabel="增加一張"
                  hitSlop={8}
                  style={styles.stepButton}
                  onPress={() => setQuantity(item.key, item.quantity + 1)}>
                  <Text style={styles.stepText}>+</Text>
                </Pressable>
              </View>
            </Pressable>
          ))}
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
  fill: { flex: 1, backgroundColor: '#000' },
  content: { padding: 16, gap: 8, paddingBottom: 32 },
  empty: { alignItems: 'center', gap: 10, marginTop: 80, paddingHorizontal: 24 },
  emptyTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },
  muted: { color: '#8a8f98', fontSize: 13 },
  primaryButton: { backgroundColor: '#208AEF', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 8 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  summary: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  stat: { flex: 1, backgroundColor: '#1c1c1f', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  statValue: { color: '#fff', fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statLabel: { color: '#8a8f98', fontSize: 12, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#141416', borderRadius: 12, padding: 8 },
  thumb: { width: 44, height: 62, borderRadius: 4, backgroundColor: '#222' },
  rowText: { flex: 1, gap: 2 },
  name: { color: '#fff', fontSize: 16, fontWeight: '600' },
  rarity: { color: '#ffd700', fontWeight: '700' },
  price: { color: '#7cd992' },
  foil: { color: FOIL_COLOR, fontWeight: '600' },
  foilBadge: { position: 'absolute', right: -4, bottom: -4, backgroundColor: FOIL_COLOR, borderRadius: 9, minWidth: 18, height: 18, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#141416' },
  foilBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  footnote: { color: '#6b6f76', fontSize: 12, lineHeight: 17, marginTop: 8, marginHorizontal: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#2a2a2e', alignItems: 'center', justifyContent: 'center' },
  stepText: { color: '#fff', fontSize: 18, fontWeight: '600', lineHeight: 20 },
  qty: { color: '#fff', fontSize: 16, fontWeight: '700', minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
