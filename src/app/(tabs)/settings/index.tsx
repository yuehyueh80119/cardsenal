import Constants from 'expo-constants';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { SectionLabel } from '@/components/ui';

import { isTestMode, useAuth } from '@/lib/auth';
import { cardIndex } from '@/lib/card-index';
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
    Alert.alert('清除全部庫存', `將刪除 ${inventory.length} 個版本、共 ${total} 張卡片的紀錄，無法復原。`, [
      { text: '取消', style: 'cancel' },
      { text: '全部清除', style: 'destructive', onPress: clearInventory },
    ]);

  const confirmClearWishlist = () =>
    Alert.alert('清除願望清單', `將刪除 ${wishlist.length} 張卡片，無法復原。`, [
      { text: '取消', style: 'cancel' },
      { text: '全部清除', style: 'destructive', onPress: clearWishlist },
    ]);

  const testNote = isTestMode ? '目前是測試模式：帳號與雲端資料都是假的（驗證碼 123456）。' : '';

  const account = user ? (
    <Section title="帳號" footer={testNote || undefined}>
      <Pressable style={styles.profileRow} onPress={() => router.push('/account')}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(user.displayName || user.email).charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.profileName} numberOfLines={1}>
            {user.displayName}
          </Text>
          <Text style={[styles.profileSub, syncError ? styles.danger : null]} numberOfLines={1}>
            {syncing ? '同步中…' : syncError ? '同步失敗，點此查看' : user.email}
          </Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
    </Section>
  ) : (
    <Section title="帳號" footer={`登入後，庫存與願望清單會備份到雲端；換手機或重新安裝 App 後登入就能找回。${testNote}`}>
      <Row label="登入 / 註冊" last onPress={() => router.push('/sign-in')} />
    </Section>
  );

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      {account}

      <Section title="掃描" footer="在掃描結果下方顯示文字辨識讀到的原始內容，辨識不準時可用來確認問題。">
        <Row
          label="顯示辨識文字"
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

      <Section title="庫存與願望清單" footer={user ? '資料存在這支手機上，並會同步到雲端。' : '資料存在這支手機上。'}>
        <Row label="卡片總數" value={`${total} 張`} />
        <Row label="版本數" value={`${inventory.length} 個`} />
        <Row label="願望清單" value={`${wishlist.length} 張`} />
        <Row label="清除全部庫存" danger onPress={inventory.length ? confirmClear : undefined} />
        <Row label="清除願望清單" danger last onPress={wishlist.length ? confirmClearWishlist : undefined} />
      </Section>

      <Section title="卡片資料" footer="卡名索引內建在 App 中，用來離線比對掃描結果；卡片詳細資料與圖片會即時從官方資料庫讀取。">
        <Row label="內建卡名索引" value={`${cardIndex.length.toLocaleString()} 張`} />
        <Row label="Grand Archive 官方資料庫" last onPress={() => Linking.openURL('https://index.gatcg.com')} />
      </Section>

      <View style={styles.brand}>
        <Image source={require('../../../../assets/images/splash-mark.png')} style={styles.brandMark} />
        <Image source={require('../../../../assets/images/splash-wordmark.png')} style={styles.brandWord} />
        <Text style={styles.brandVersion}>版本 {Constants.expoConfig?.version ?? '-'}</Text>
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
