import { Stack } from 'expo-router';

import { stackScreenOptions } from '@/theme';

export default function Layout() {
  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="index" options={{ title: '庫存', headerLargeTitle: true }} />
    </Stack>
  );
}
