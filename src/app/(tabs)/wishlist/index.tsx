import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { imageUrl } from '@/lib/api';
import { FOIL_COLOR } from '@/components/finish-toggle';
import { moveWishlistToInventory, removeFromWishlist, useInventory, useWishlist } from '@/lib/inventory';
import { finishPrice, formatUsd } from '@/lib/prices';

export default function WishlistScreen() {
  const items = useWishlist();
  const inventory = useInventory();
  const ownedOf = (key: string) => inventory.find((i) => i.key === key)?.quantity ?? 0;

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      {items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>願望清單是空的</Text>
          <Text style={styles.muted}>在「資料庫」或卡片資料頁點 ♡，把想要的卡片加進來。</Text>
          <Pressable style={styles.primaryButton} onPress={() => router.navigate('/database')}>
            <Text style={styles.primaryButtonText}>瀏覽資料庫</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Text style={styles.summary}>
            想要 {items.length} 張卡片 · 約 {formatUsd(items.reduce((sum, i) => sum + (finishPrice(i.editionUuid, i.foil) ?? 0), 0))}
          </Text>
          {items.map((item) => {
            const owned = ownedOf(item.key);
            return (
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
                      <Text style={item.foil ? styles.foil : styles.price}>
                        {' · '}
                        {formatUsd(finishPrice(item.editionUuid, item.foil))}
                      </Text>
                    ) : null}
                  </Text>
                  {owned > 0 ? <Text style={styles.owned}>庫存已有 {owned} 張</Text> : null}
                </View>
                <Pressable
                  accessibilityLabel={`已取得 ${item.name}${item.foil ? '（閃卡）' : ''}，移到庫存`}
                  hitSlop={6}
                  style={styles.gotButton}
                  onPress={() => moveWishlistToInventory(item.key)}>
                  <Text style={styles.gotText}>已取得</Text>
                </Pressable>
                <Pressable
                  accessibilityLabel={`把 ${item.name} 移出願望清單`}
                  hitSlop={6}
                  style={styles.removeButton}
                  onPress={() => removeFromWishlist(item.key)}>
                  <Text style={styles.removeText}>✕</Text>
                </Pressable>
              </Pressable>
            );
          })}
          <Text style={styles.hint}>「已取得」會把卡片加入庫存並從願望清單移除。</Text>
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
  muted: { color: '#8a8f98', fontSize: 13, textAlign: 'left' },
  primaryButton: { backgroundColor: '#208AEF', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 8 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  summary: { color: '#8a8f98', fontSize: 13, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#141416', borderRadius: 12, padding: 8 },
  thumb: { width: 44, height: 62, borderRadius: 4, backgroundColor: '#222' },
  rowText: { flex: 1, gap: 2 },
  name: { color: '#fff', fontSize: 16, fontWeight: '600' },
  rarity: { color: '#ffd700', fontWeight: '700' },
  price: { color: '#7cd992' },
  foil: { color: FOIL_COLOR, fontWeight: '600' },
  foilBadge: { position: 'absolute', right: -4, bottom: -4, backgroundColor: FOIL_COLOR, borderRadius: 9, minWidth: 18, height: 18, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#141416' },
  foilBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  owned: { color: '#7cd992', fontSize: 12, fontWeight: '600' },
  gotButton: { backgroundColor: '#2f6b3a', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  gotText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  removeButton: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2a2a2e' },
  removeText: { color: '#bbb', fontSize: 14, fontWeight: '700' },
  hint: { color: '#6b6f76', fontSize: 12, marginTop: 8, textAlign: 'center' },
});
