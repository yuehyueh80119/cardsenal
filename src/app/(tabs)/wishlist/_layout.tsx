import { Stack } from 'expo-router';

import { tr } from '@/lib/i18n';
import { stackScreenOptions } from '@/theme';

export default function Layout() {
  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="index" options={{ title: tr('願望清單', 'Wishlist'), headerLargeTitle: true }} />
    </Stack>
  );
}
