import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { deleteAccount, isTestMode, signOut, syncNow, updateDisplayName, useAuth } from '@/lib/auth';
import { useInventory, useWishlist } from '@/lib/inventory';

function timeAgo(iso: string | null): string {
  if (!iso) return '尚未同步';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 10) return '剛剛';
  if (s < 60) return `${s} 秒前`;
  if (s < 3600) return `${Math.floor(s / 60)} 分鐘前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小時前`;
  return `${Math.floor(s / 86400)} 天前`;
}

export default function AccountScreen() {
  const { session, lastSyncedAt, syncing, syncError } = useAuth();
  const inventory = useInventory();
  const wishlist = useWishlist();
  const [name, setName] = useState(session?.user.displayName ?? '');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [, tick] = useState(0);

  // Keep "N 分鐘前" fresh.
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(t);
  }, []);

  // Signed out (or account deleted) while this screen is open.
  useEffect(() => {
    if (!session) router.back();
  }, [session]);

  if (!session) return <View style={styles.fill} />;
  const { user } = session;
  const total = inventory.reduce((n, i) => n + i.quantity, 0);
  const nameChanged = name.trim() !== user.displayName && name.trim().length > 0;

  const saveName = async () => {
    setSaving(true);
    try {
      await updateDisplayName(name);
    } catch (err) {
      Alert.alert('無法儲存', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmSignOut = () =>
    Alert.alert('登出', '登出後，這支手機上的庫存與願望清單仍會保留；之後重新登入會再和雲端合併。', [
      { text: '取消', style: 'cancel' },
      { text: '登出', style: 'destructive', onPress: signOut },
    ]);

  const confirmDelete = () =>
    Alert.alert(
      '刪除帳號',
      `將永久刪除帳號 ${user.email} 以及雲端上的庫存與願望清單，無法復原。\n\n這支手機上的資料會保留。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '永久刪除',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAccount();
            } catch (err) {
              setDeleting(false);
              Alert.alert('刪除失敗', err instanceof Error ? err.message : String(err));
            }
          },
        },
      ],
    );

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      {isTestMode ? (
        <View style={styles.testBanner}>
          <Text style={styles.testBannerText}>測試模式：帳號與雲端資料都是假的，只存在這支手機上。</Text>
        </View>
      ) : null}

      <View style={styles.profile}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(user.displayName || user.email).charAt(0).toUpperCase()}</Text>
        </View>
        <Text style={styles.displayName}>{user.displayName}</Text>
        <Text style={styles.muted}>{user.email}</Text>
        <Text style={styles.muted}>加入於 {new Date(user.createdAt).toLocaleDateString('zh-TW')}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>暱稱</Text>
        <View style={[styles.group, styles.nameRow]}>
          <TextInput
            style={styles.nameInput}
            value={name}
            onChangeText={setName}
            maxLength={30}
            placeholder="暱稱"
            placeholderTextColor="#666"
            returnKeyType="done"
            onSubmitEditing={() => nameChanged && saveName()}
          />
          <Pressable style={[styles.smallButton, (!nameChanged || saving) && styles.disabled]} disabled={!nameChanged || saving} onPress={saveName}>
            {saving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.smallButtonText}>儲存</Text>}
          </Pressable>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>雲端同步</Text>
        <View style={styles.group}>
          <View style={[styles.row, styles.rowDivider]}>
            <Text style={styles.label}>狀態</Text>
            {syncing ? (
              <View style={styles.inline}>
                <ActivityIndicator color="#8a8f98" size="small" />
                <Text style={styles.value}>同步中…</Text>
              </View>
            ) : syncError ? (
              <Text style={styles.error} numberOfLines={2}>
                同步失敗
              </Text>
            ) : (
              <Text style={styles.ok}>✓ 已同步 · {timeAgo(lastSyncedAt)}</Text>
            )}
          </View>
          <View style={[styles.row, styles.rowDivider]}>
            <Text style={styles.label}>庫存</Text>
            <Text style={styles.value}>
              {total} 張（{inventory.length} 個版本）
            </Text>
          </View>
          <View style={[styles.row, styles.rowDivider]}>
            <Text style={styles.label}>願望清單</Text>
            <Text style={styles.value}>{wishlist.length} 張</Text>
          </View>
          <Pressable style={styles.row} disabled={syncing} onPress={syncNow}>
            <Text style={[styles.label, styles.link, syncing && styles.disabled]}>立即同步</Text>
          </Pressable>
        </View>
        <Text style={styles.footer}>
          {syncError ? `${syncError}。` : ''}
          庫存或願望清單有變動時會自動同步。換手機或重新安裝 App 後，登入同一個帳號就會把雲端資料合併回來。
        </Text>
      </View>

      <View style={styles.section}>
        <View style={styles.group}>
          <Pressable style={[styles.row, styles.rowDivider]} onPress={confirmSignOut}>
            <Text style={[styles.label, styles.danger]}>登出</Text>
          </Pressable>
          <Pressable style={styles.row} onPress={confirmDelete} disabled={deleting}>
            <Text style={[styles.label, styles.danger]}>{deleting ? '刪除中…' : '刪除帳號'}</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  content: { padding: 16, gap: 24, paddingBottom: 40 },
  testBanner: { backgroundColor: '#3a3010', borderRadius: 10, padding: 10 },
  testBannerText: { color: '#ffd700', fontSize: 13 },
  profile: { alignItems: 'center', gap: 4 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#208AEF', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  avatarText: { color: '#fff', fontSize: 30, fontWeight: '700' },
  displayName: { color: '#fff', fontSize: 22, fontWeight: '700' },
  muted: { color: '#8a8f98', fontSize: 13 },
  section: { gap: 6 },
  sectionTitle: { color: '#8a8f98', fontSize: 13, marginLeft: 16 },
  group: { backgroundColor: '#1c1c1f', borderRadius: 12, overflow: 'hidden' },
  footer: { color: '#6b6f76', fontSize: 12, marginHorizontal: 16, lineHeight: 17 },
  nameRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 8, gap: 8 },
  nameInput: { flex: 1, color: '#fff', fontSize: 16, paddingVertical: 12 },
  smallButton: { backgroundColor: '#208AEF', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6, minWidth: 56, alignItems: 'center' },
  smallButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 46, paddingHorizontal: 16, paddingVertical: 10 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#38383c' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { color: '#fff', fontSize: 16 },
  value: { color: '#8a8f98', fontSize: 15 },
  ok: { color: '#7cd992', fontSize: 15 },
  error: { color: '#ff8a80', fontSize: 15 },
  link: { color: '#7cc4ff' },
  danger: { color: '#ff6b6b' },
  disabled: { opacity: 0.4 },
});
