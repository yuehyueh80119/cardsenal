import Constants from 'expo-constants';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { SectionLabel } from '@/components/ui';

import { isTestMode, useAuth } from '@/lib/auth';
import { cardIndex } from '@/lib/card-index';
import { formatNumber, plural, tr } from '@/lib/i18n';
import {
  clearInventory,
  clearWishlist,
  updateSettings,
  useInventory,
  useSettings,
  useWishlist,
} from '@/lib/inventory';
import { colors, fonts, gradients, radius } from '@/theme';

function Section({ title, footer, children }: { title: string; footer?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionLabel>{title}</SectionLabel>
      <View style={styles.group}>{children}</View>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

function Row({ label, value, onPress, danger, last, right }: {
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  last?: boolean;
  right?: ReactNode;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && styles.pressed]}
      onPress={onPress}
      disabled={!onPress}>
      <Text style={[styles.label, danger && styles.danger, !onPress && danger && styles.disabled]}>{label}</Text>
      {right ?? (value ? <Text style={styles.value}>{value}</Text> : onPress && !danger ? <Text style={styles.chevron}>›</Text> : null)}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const settings = useSettings();
  const inventory = useInventory();
  const wishlist = useWishlist();
  const { session, syncing, syncError } = useAuth();
  const user = session?.user;
  const total = inventory.reduce((n, i) => n + i.quantity, 0);

  const confirmClear = () =>
    Alert.alert(
      tr('清除全部庫存', 'Clear collection'),
      tr(
        `將刪除 ${inventory.length} 個版本、共 ${total} 張卡片的紀錄，無法復原。`,
        `This deletes ${inventory.length} ${plural(inventory.length, 'edition', 'editions')} (${total} ${plural(total, 'card', 'cards')}). This can’t be undone.`,
      ),
      [
        { text: tr('取消', 'Cancel'), style: 'cancel' },
        { text: tr('全部清除', 'Clear all'), style: 'destructive', onPress: clearInventory },
      ],
    );

  const confirmClearWishlist = () =>
    Alert.alert(
      tr('清除願望清單', 'Clear wishlist'),
      tr(
        `將刪除 ${wishlist.length} 張卡片，無法復原。`,
        `This deletes ${wishlist.length} ${plural(wishlist.length, 'card', 'cards')}. This can’t be undone.`,
      ),
      [
        { text: tr('取消', 'Cancel'), style: 'cancel' },
        { text: tr('全部清除', 'Clear all'), style: 'destructive', onPress: clearWishlist },
      ],
    );

  const testNote = isTestMode
    ? tr('目前是測試模式：帳號與雲端資料都是假的（驗證碼 123456）。', 'Test mode: the account and cloud data are fake (code 123456).')
    : '';

  const account = user ? (
    <Section title={tr('帳號', 'Account')} footer={testNote || undefined}>
      <Pressable style={styles.profileRow} onPress={() => router.push('/account')}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(user.displayName || user.email).charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.profileName} numberOfLines={1}>
            {user.displayName}
          </Text>
          <Text style={[styles.profileSub, syncError ? styles.danger : null]} numberOfLines={1}>
            {syncing ? tr('同步中…', 'Syncing…') : syncError ? tr('同步失敗，點此查看', 'Sync failed. Tap for details.') : user.email}
          </Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
    </Section>
  ) : (
    <Section
      title={tr('帳號', 'Account')}
      footer={tr(
        `登入後，庫存與願望清單會備份到雲端；換手機或重新安裝 App 後登入就能找回。${testNote}`,
        `Sign in to back up your collection and wishlist to the cloud. On a new phone or after reinstalling, sign in to get them back.${testNote ? ` ${testNote}` : ''}`,
      )}>
      <Row label={tr('登入 / 註冊', 'Sign in / Sign up')} last onPress={() => router.push('/sign-in')} />
    </Section>
  );

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      {account}

      <Section
        title={tr('掃描', 'Scan')}
        footer={tr(
          '在掃描結果下方顯示文字辨識讀到的原始內容，辨識不準時可用來確認問題。',
          'Shows the raw text read by text recognition below scan results. Useful for checking why a scan was misread.',
        )}>
        <Row
          label={tr('顯示辨識文字', 'Show recognized text')}
          last
          right={
            <Switch
              value={settings.showOcrText}
              onValueChange={(v) => updateSettings({ showOcrText: v })}
              trackColor={{ true: colors.goldDeep, false: colors.surfaceRaised }}
              thumbColor={settings.showOcrText ? colors.goldLight : undefined}
              ios_backgroundColor={colors.surfaceRaised}
            />
          }
        />
      </Section>

      <Section
        title={tr('庫存與願望清單', 'Collection & Wishlist')}
        footer={
          user
            ? tr('資料存在這支手機上，並會同步到雲端。', 'Stored on this phone and synced to the cloud.')
            : tr('資料存在這支手機上。', 'Stored on this phone.')
        }>
        <Row label={tr('卡片總數', 'Total cards')} value={tr(`${total} 張`, `${total}`)} />
        <Row label={tr('版本數', 'Editions')} value={tr(`${inventory.length} 個`, `${inventory.length}`)} />
        <Row label={tr('願望清單', 'Wishlist')} value={tr(`${wishlist.length} 張`, `${wishlist.length} ${plural(wishlist.length, 'card', 'cards')}`)} />
        <Row label={tr('清除全部庫存', 'Clear collection')} danger onPress={inventory.length ? confirmClear : undefined} />
        <Row label={tr('清除願望清單', 'Clear wishlist')} danger last onPress={wishlist.length ? confirmClearWishlist : undefined} />
      </Section>

      <Section
        title={tr('卡片資料', 'Card data')}
        footer={tr(
          '卡名索引內建在 App 中，用來離線比對掃描結果；卡片詳細資料與圖片會即時從官方資料庫讀取。',
          'The card name index is built into the app to match scans offline. Card details and images load live from the official database.',
        )}>
        <Row
          label={tr('內建卡名索引', 'Built-in card index')}
          value={tr(`${formatNumber(cardIndex.length)} 張`, `${formatNumber(cardIndex.length)} ${plural(cardIndex.length, 'card', 'cards')}`)}
        />
        <Row label={tr('Grand Archive 官方資料庫', 'Grand Archive Database')} last onPress={() => Linking.openURL('https://index.gatcg.com')} />
      </Section>

      <View style={styles.brand}>
        <Image source={require('../../../../assets/images/splash-mark.png')} style={styles.brandMark} />
        <Image source={require('../../../../assets/images/splash-wordmark.png')} style={styles.brandWord} />
        <Text style={styles.brandVersion}>
          {tr('版本', 'Version')} {Constants.expoConfig?.version ?? '-'}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 26, paddingBottom: 40 },
  section: { gap: 8 },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  footer: { color: colors.textFaint, fontSize: 12, marginHorizontal: 4, lineHeight: 17 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 16, paddingVertical: 10 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  pressed: { backgroundColor: colors.surfaceRaised },
  label: { color: colors.text, fontSize: 16, flexShrink: 1 },
  danger: { color: colors.danger },
  disabled: { opacity: 0.4 },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundImage: 'linear-gradient(120deg, rgba(233,203,131,0.14) 0%, rgba(233,203,131,0) 70%)',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.gold,
    backgroundImage: gradients.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.onGold, fontSize: 22, fontFamily: fonts.display },
  profileName: { color: colors.text, fontSize: 17, fontWeight: '600' },
  profileSub: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  chevron: { color: colors.gold, fontSize: 24, fontWeight: '300', opacity: 0.8 },
  value: { color: colors.textMuted, fontSize: 16, fontVariant: ['tabular-nums'] },
  brand: { alignItems: 'center', gap: 8, marginTop: 8, opacity: 0.85 },
  brandMark: { width: 56, height: 56 },
  brandWord: { width: 132, height: 22 },
  brandVersion: { color: colors.textFaint, fontSize: 12, letterSpacing: 1 },
});
