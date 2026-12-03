import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

// Loaded at startup so signed-in users sync changes from any screen.
import '@/lib/auth';
import { isStorageReady, storageReady } from '@/lib/storage-ready';

export default function RootLayout() {
  // Web only: wait for local storage before any screen reads the inventory (see storage-ready.ts).
  const [ready, setReady] = useState(isStorageReady);
  useEffect(() => {
    if (!ready) storageReady.then(() => setReady(true));
  }, [ready]);
  if (!ready) return null;

  return (
    <ThemeProvider value={DarkTheme}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="search" options={{ title: '搜尋卡片' }} />
        <Stack.Screen name="card/[slug]" options={{ title: '卡片資料' }} />
        <Stack.Screen name="account" options={{ title: '會員資料' }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false, presentation: 'modal' }} />
      </Stack>
    </ThemeProvider>
  );
}
