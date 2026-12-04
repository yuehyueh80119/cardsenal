import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { deleteAccount, isTestMode, sendPendingChanges, signOut, syncNow, updateDisplayName, useAuth } from '@/lib/auth';
import { GoldButton, SectionLabel } from '@/components/ui';
import { formatDate, plural, tr } from '@/lib/i18n';
import { useInventory, useWishlist } from '@/lib/inventory';
import { colors, fonts, gradients, radius } from '@/theme';

function timeAgo(iso: string | null): string {
  if (!iso) return tr('尚未同步', 'not yet');
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 10) return tr('剛剛', 'just now');
  if (s < 60) return tr(`${s} 秒前`, `${s}s ago`);
  if (s < 3600) return tr(`${Math.floor(s / 60)} 分鐘前`, `${Math.floor(s / 60)} min ago`);
  if (s < 86400) return tr(`${Math.floor(s / 3600)} 小時前`, `${Math.floor(s / 3600)}h ago`);
  return tr(`${Math.floor(s / 86400)} 天前`, `${Math.floor(s / 86400)}d ago`);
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
      Alert.alert(tr('無法儲存', 'Couldn’t save'), err instanceof Error ? err.message : String(err));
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
    Alert.alert(
      tr('還有變更沒同步', 'Unsynced changes'),
      tr(
        `有 ${left} 筆變更還沒上傳到雲端（可能沒有網路）。現在登出，這些變更會遺失。`,
        `${left} ${plural(left, 'change hasn’t', 'changes haven’t')} been uploaded yet (you may be offline). If you sign out now, ${plural(left, 'it', 'they')} will be lost.`,
      ),
      [
        { text: tr('取消', 'Cancel'), style: 'cancel' },
        { text: tr('仍要登出', 'Sign out anyway'), style: 'destructive', onPress: () => signOut() },
      ],
    );
  };

  const confirmSignOut = () =>
    Alert.alert(
      tr('登出', 'Sign out'),
      tr(
        '登出後，這支手機上的庫存與願望清單會清空。重新登入後會從雲端取回。',
        'Your collection and wishlist will be removed from this phone. Sign in again to restore them from the cloud.',
      ),
      [
        { text: tr('取消', 'Cancel'), style: 'cancel' },
        { text: tr('登出', 'Sign out'), style: 'destructive', onPress: finishSignOut },
      ],
    );

  const confirmDelete = () =>
    Alert.alert(
      tr('刪除帳號', 'Delete account'),
      tr(
        `將永久刪除帳號 ${user.email} 以及雲端上的庫存與願望清單，無法復原。\n\n這支手機上的資料會保留。`,
        `This permanently deletes the account ${user.email} and its collection and wishlist in the cloud. This can’t be undone.\n\nThe data on this phone will be kept.`,
      ),
      [
        { text: tr('取消', 'Cancel'), style: 'cancel' },
        {
          text: tr('永久刪除', 'Delete forever'),
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAccount();
            } catch (err) {
              setDeleting(false);
              Alert.alert(tr('刪除失敗', 'Couldn’t delete account'), err instanceof Error ? err.message : String(err));
            }
          },
        },
      ],
    );

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      {isTestMode ? (
        <View style={styles.testBanner}>
          <Text style={styles.testBannerText}>
            {tr('測試模式：帳號與雲端資料都是假的，只存在這支手機上。', 'Test mode: the account and cloud data are fake and live only on this phone.')}
          </Text>
        </View>
      ) : null}

      <View style={styles.profile}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(user.displayName || user.email).charAt(0).toUpperCase()}</Text>
        </View>
        <Text style={styles.displayName}>{user.displayName}</Text>
        <Text style={styles.muted}>{user.email}</Text>
        <Text style={styles.muted}>{tr(`加入於 ${formatDate(new Date(user.createdAt))}`, `Joined ${formatDate(new Date(user.createdAt))}`)}</Text>
      </View>

      <View style={styles.section}>
        <SectionLabel>{tr('暱稱', 'Display name')}</SectionLabel>
        <View style={[styles.group, styles.nameRow]}>
          <TextInput
            style={styles.nameInput}
            value={name}
            onChangeText={setName}
            maxLength={30}
            placeholder={tr('暱稱', 'Display name')}
            placeholderTextColor={colors.textFaint}
            selectionColor={colors.gold}
            returnKeyType="done"
            onSubmitEditing={() => nameChanged && saveName()}
          />
          <GoldButton label={tr('儲存', 'Save')} size="sm" disabled={!nameChanged} busy={saving} onPress={saveName} />
        </View>
      </View>

      <View style={styles.section}>
        <SectionLabel>{tr('雲端同步', 'Cloud sync')}</SectionLabel>
        <View style={styles.group}>
          <View style={[styles.row, styles.rowDivider]}>
            <Text style={styles.label}>{tr('狀態', 'Status')}</Text>
            {syncing ? (
              <View style={styles.inline}>
                <ActivityIndicator color={colors.gold} size="small" />
                <Text style={styles.value}>{tr('同步中…', 'Syncing…')}</Text>
              </View>
            ) : syncError ? (
              <Text style={styles.error} numberOfLines={2}>
                {tr('同步失敗', 'Sync failed')}
              </Text>
            ) : (
              <Text style={styles.ok}>
                {tr('✓ 已同步', '✓ Synced')} · {timeAgo(lastSyncedAt)}
              </Text>
            )}
          </View>
          <View style={[styles.row, styles.rowDivider]}>
            <Text style={styles.label}>{tr('庫存', 'Collection')}</Text>
            <Text style={styles.value}>
              {tr(
                `${total} 張（${inventory.length} 個版本）`,
                `${total} ${plural(total, 'card', 'cards')} (${inventory.length} ${plural(inventory.length, 'edition', 'editions')})`,
              )}
            </Text>
          </View>
          <View style={[styles.row, styles.rowDivider]}>
            <Text style={styles.label}>{tr('願望清單', 'Wishlist')}</Text>
            <Text style={styles.value}>
              {tr(`${wishlist.length} 張`, `${wishlist.length} ${plural(wishlist.length, 'card', 'cards')}`)}
            </Text>
          </View>
          <Pressable style={styles.row} disabled={syncing} onPress={syncNow}>
            <Text style={[styles.label, styles.link, syncing && styles.disabled]}>{tr('立即同步', 'Sync now')}</Text>
            <Text style={[styles.link, styles.chevron]}>↻</Text>
          </Pressable>
        </View>
        <Text style={styles.footer}>
          {syncError ? tr(`${syncError}。`, `${syncError}. `) : ''}
          {tr(
            '庫存或願望清單有變動時會自動同步。換手機或重新安裝 App 後，登入同一個帳號就會把雲端資料合併回來。',
            'Changes to your collection or wishlist sync automatically. On a new phone or after reinstalling, sign in to the same account to merge your cloud data back.',
          )}
        </Text>
      </View>

      <View style={styles.section}>
        <View style={styles.group}>
          <Pressable style={[styles.row, styles.rowDivider]} onPress={confirmSignOut} disabled={signingOut}>
            <Text style={[styles.label, styles.danger]}>{signingOut ? tr('登出中…', 'Signing out…') : tr('登出', 'Sign out')}</Text>
          </Pressable>
          <Pressable style={styles.row} onPress={confirmDelete} disabled={deleting}>
            <Text style={[styles.label, styles.danger]}>{deleting ? tr('刪除中…', 'Deleting…') : tr('刪除帳號', 'Delete account')}</Text>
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
