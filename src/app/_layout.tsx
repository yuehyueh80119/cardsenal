import { Cinzel_600SemiBold, Cinzel_700Bold, useFonts } from '@expo-google-fonts/cinzel';
import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { AnimatedSplash } from '@/components/animated-splash';
// Loaded at startup so signed-in users sync changes from any screen.
import '@/lib/auth';
import { useAppUpdates } from '@/lib/app-updates';
import { tr } from '@/lib/i18n';
import { isStorageReady, storageReady } from '@/lib/storage-ready';
import { navigationTheme, stackScreenOptions } from '@/theme';

export default function RootLayout() {
  // New prices and EAS updates (card data) as soon as the app opens.
  useAppUpdates();
  // Web only: wait for local storage before any screen reads the inventory (see storage-ready.ts).
  const [ready, setReady] = useState(isStorageReady);
  // Cinzel for Latin display text (card names, numbers). A failed load falls back to the system font.
  const [fontsLoaded, fontError] = useFonts({ Cinzel_600SemiBold, Cinzel_700Bold });
  useEffect(() => {
    if (!ready) storageReady.then(() => setReady(true));
  }, [ready]);
  if (!ready || (!fontsLoaded && !fontError)) return null;

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="light" />
      <Stack screenOptions={{ ...stackScreenOptions, headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="search" options={{ title: tr('搜尋卡片', 'Search Cards') }} />
        <Stack.Screen name="card/[slug]" options={{ title: tr('卡片資料', 'Card Details') }} />
        <Stack.Screen
          name="add/[slug]"
          options={{
            headerShown: false,
            presentation: 'formSheet',
            sheetAllowedDetents: [0.6, 1],
            sheetGrabberVisible: true,
            sheetCornerRadius: 22,
          }}
        />
        <Stack.Screen
          name="wish/[slug]"
          options={{
            headerShown: false,
            presentation: 'formSheet',
            sheetAllowedDetents: [0.6, 1],
            sheetGrabberVisible: true,
            sheetCornerRadius: 22,
          }}
        />
        <Stack.Screen name="account" options={{ title: tr('會員資料', 'Account') }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false, presentation: 'modal' }} />
      </Stack>
      <AnimatedSplash />
    </ThemeProvider>
  );
}
