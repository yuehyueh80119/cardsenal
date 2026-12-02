import { Stack } from 'expo-router';

export default function Layout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: '設定', headerLargeTitle: true }} />
    </Stack>
  );
}
