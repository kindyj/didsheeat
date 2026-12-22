import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useServices, useSessionStatus } from '@/services';

export default function RootLayout() {
  const { session, sign_outs } = useServices();
  const status = useSessionStatus();

  useEffect(() => {
    void session.load();
  }, [session]);

  useEffect(() => {
    void sign_outs.sendAll();
    const listening = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sign_outs.sendAll();
    });
    return () => listening.remove();
  }, [sign_outs]);

  // Which screens there are depends on the session, so nothing is shown until it is known.
  if (status === 'loading') return null;
  const is_signed_in = status === 'signed_in';

  // A screen not named here, such as a mailed link's or the privacy policy, is open to everybody.
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#ffffff' } }}>
        <Stack.Protected guard={is_signed_in} redirectTo="sign-in">
          <Stack.Screen name="index" options={{ title: 'Did She Eat' }} />
        </Stack.Protected>
        <Stack.Protected guard={!is_signed_in} redirectTo="index">
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-up" />
          <Stack.Screen name="forgot-password" />
          <Stack.Screen name="check-your-email" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
