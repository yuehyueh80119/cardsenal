import { NativeTabs } from 'expo-router/native-tabs';

import { tr } from '@/lib/i18n';
import { colors } from '@/theme';

// Five tabs is the most Android's bottom navigation allows, so account lives in 設定.
export default function TabLayout() {
  return (
    <NativeTabs
      tintColor={colors.gold}
      iconColor={{ default: colors.textMuted, selected: colors.gold }}
      labelStyle={{ default: { color: colors.textMuted }, selected: { color: colors.gold } }}
      backgroundColor={colors.bg}
      indicatorColor="rgba(233,203,131,0.16)">
      <NativeTabs.Trigger name="inventory">
        <NativeTabs.Trigger.Icon sf="rectangle.stack.fill" md="inventory_2" />
        <NativeTabs.Trigger.Label>{tr('庫存', 'Collection')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="wishlist">
        <NativeTabs.Trigger.Icon sf="heart.fill" md="favorite" />
        <NativeTabs.Trigger.Label>{tr('願望清單', 'Wishlist')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf="camera.viewfinder" md="document_scanner" />
        <NativeTabs.Trigger.Label>{tr('掃描', 'Scan')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      {/* The database tab is a long FlatList, which native tabs can't track for the transparent scroll edge. */}
      <NativeTabs.Trigger name="database" disableTransparentOnScrollEdge>
        <NativeTabs.Trigger.Icon sf="books.vertical.fill" md="library_books" />
        <NativeTabs.Trigger.Label>{tr('資料庫', 'Database')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
        <NativeTabs.Trigger.Label>{tr('設定', 'Settings')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
