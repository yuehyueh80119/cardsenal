import { Stack } from 'expo-router';

import { tr } from '@/lib/i18n';
import { stackScreenOptions } from '@/theme';

export default function Layout() {
  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="index" options={{ title: tr('庫存', 'Collection'), headerLargeTitle: true }} />
    </Stack>
  );
}
