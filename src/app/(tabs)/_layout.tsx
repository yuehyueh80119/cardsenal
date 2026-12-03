import { NativeTabs } from 'expo-router/native-tabs';

import { useWishlist } from '@/lib/inventory';
import { colors } from '@/theme';

const badge = (n: number) => (n > 999 ? '999+' : String(n));

// Five tabs is the most Android's bottom navigation allows, so account lives in 設定.
export default function TabLayout() {
  const wishlist = useWishlist();

  return (
    <NativeTabs
      tintColor={colors.gold}
      iconColor={{ default: colors.textMuted, selected: colors.gold }}
      labelStyle={{ default: { color: colors.textMuted }, selected: { color: colors.gold } }}
      backgroundColor={colors.bg}
      badgeBackgroundColor={colors.gold}
      badgeTextColor={colors.onGold}
      indicatorColor="rgba(233,203,131,0.16)">
      <NativeTabs.Trigger name="inventory">
        <NativeTabs.Trigger.Icon sf="rectangle.stack.fill" md="inventory_2" />
        <NativeTabs.Trigger.Label>庫存</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="wishlist">
        <NativeTabs.Trigger.Icon sf="heart.fill" md="favorite" />
        <NativeTabs.Trigger.Label>願望清單</NativeTabs.Trigger.Label>
        {wishlist.length > 0 ? <NativeTabs.Trigger.Badge>{badge(wishlist.length)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf="camera.viewfinder" md="document_scanner" />
        <NativeTabs.Trigger.Label>掃描</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      {/* The database tab is a long FlatList, which native tabs can't track for the transparent scroll edge. */}
      <NativeTabs.Trigger name="database" disableTransparentOnScrollEdge>
        <NativeTabs.Trigger.Icon sf="books.vertical.fill" md="library_books" />
        <NativeTabs.Trigger.Label>資料庫</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
        <NativeTabs.Trigger.Label>設定</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
