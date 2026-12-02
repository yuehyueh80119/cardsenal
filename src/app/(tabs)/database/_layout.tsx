import { Stack } from 'expo-router';

export default function Layout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: '資料庫', headerLargeTitle: true }} />
    </Stack>
  );
}
