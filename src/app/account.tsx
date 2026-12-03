import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { deleteAccount, isTestMode, sendPendingChanges, signOut, syncNow, updateDisplayName, useAuth } from '@/lib/auth';
import { GoldButton, SectionLabel } from '@/components/ui';
import { useInventory, useWishlist } from '@/lib/inventory';
import { colors, fonts, gradients, radius } from '@/theme';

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
  const [signingOut, setSigningOut] = useState(false);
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

  // Unsent changes go up first, so clearing the device loses nothing the cloud doesn't have.
  const finishSignOut = async () => {
    setSigningOut(true);
    const left = await sendPendingChanges();
    setSigningOut(false);
    if (left === 0) return signOut();
    Alert.alert('還有變更沒同步', `有 ${left} 筆變更還沒上傳到雲端（可能沒有網路）。現在登出，這些變更會遺失。`, [
      { text: '取消', style: 'cancel' },
      { text: '仍要登出', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  const confirmSignOut = () =>
    Alert.alert('登出', '登出後，這支手機上的庫存與願望清單會清空。重新登入後會從雲端取回。', [
      { text: '取消', style: 'cancel' },
      { text: '登出', style: 'destructive', onPress: finishSignOut },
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
        <SectionLabel>暱稱</SectionLabel>
        <View style={[styles.group, styles.nameRow]}>
          <TextInput
            style={styles.nameInput}
            value={name}
            onChangeText={setName}
            maxLength={30}
            placeholder="暱稱"
            placeholderTextColor={colors.textFaint}
            selectionColor={colors.gold}
            returnKeyType="done"
            onSubmitEditing={() => nameChanged && saveName()}
          />
          <GoldButton label="儲存" size="sm" disabled={!nameChanged} busy={saving} onPress={saveName} />
        </View>
      </View>

      <View style={styles.section}>
        <SectionLabel>雲端同步</SectionLabel>
        <View style={styles.group}>
          <View style={[styles.row, styles.rowDivider]}>
            <Text style={styles.label}>狀態</Text>
            {syncing ? (
              <View style={styles.inline}>
                <ActivityIndicator color={colors.gold} size="small" />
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
            <Text style={[styles.link, styles.chevron]}>↻</Text>
          </Pressable>
        </View>
        <Text style={styles.footer}>
          {syncError ? `${syncError}。` : ''}
          庫存或願望清單有變動時會自動同步。換手機或重新安裝 App 後，登入同一個帳號就會把雲端資料合併回來。
        </Text>
      </View>

      <View style={styles.section}>
        <View style={styles.group}>
          <Pressable style={[styles.row, styles.rowDivider]} onPress={confirmSignOut} disabled={signingOut}>
            <Text style={[styles.label, styles.danger]}>{signingOut ? '登出中…' : '登出'}</Text>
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
  fill: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 24, paddingBottom: 40 },
  testBanner: { backgroundColor: 'rgba(233,203,131,0.10)', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, borderRadius: radius.sm, padding: 10 },
  testBannerText: { color: colors.gold, fontSize: 13 },
  profile: { alignItems: 'center', gap: 4, paddingTop: 8 },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.gold,
    backgroundImage: gradients.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    boxShadow: '0 0 28px rgba(233,203,131,0.35)',
  },
  avatarText: { color: colors.onGold, fontSize: 36, fontFamily: fonts.display },
  displayName: { color: colors.text, fontSize: 22, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 13 },
  section: { gap: 8 },
  group: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  footer: { color: colors.textFaint, fontSize: 12, marginHorizontal: 4, lineHeight: 17 },
  nameRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 8, gap: 8 },
  nameInput: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 16, paddingVertical: 10 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { color: colors.text, fontSize: 16 },
  value: { color: colors.textMuted, fontSize: 15, fontVariant: ['tabular-nums'] },
  ok: { color: colors.success, fontSize: 15 },
  error: { color: colors.danger, fontSize: 15 },
  link: { color: colors.gold },
  chevron: { fontSize: 18 },
  danger: { color: colors.danger },
  disabled: { opacity: 0.4 },
});
