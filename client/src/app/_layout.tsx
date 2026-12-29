import { Stack } from 'expo-router';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { NewBuildNotice } from '@/install';
import { loadKept, useChoice, useServices, useSessionStatus } from '@/services';
import { paintPageBackground, useTheme } from '@/theme';

export default function RootLayout() {
  const services = useServices();
  const { sign_outs } = services;
  const status = useSessionStatus();
  const theme_name = useChoice(services.theme_name);
  const theme = useTheme();

  useEffect(() => {
    void loadKept(services);
  }, [services]);

  useEffect(() => {
    paintPageBackground(theme_name);
  }, [theme_name]);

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
  // The router paints its own background behind the screens, pale unless told otherwise.
  const router_theme = theme_name === 'dark' ? DarkTheme : DefaultTheme;

  // A screen not named here, such as a mailed link's, the one Google sends the browser back to or
  // the privacy policy, is open to everybody.
  return (
    <ThemeProvider
      value={{ ...router_theme, colors: { ...router_theme.colors, background: theme.ground } }}
    >
      <StatusBar style={theme_name === 'dark' ? 'light' : 'dark'} />
      <NewBuildNotice />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.ground } }}
      >
        <Stack.Protected guard={is_signed_in} redirectTo="sign-in">
          <Stack.Screen name="index" options={{ title: 'Did She Eat' }} />
          <Stack.Screen name="day" />
          <Stack.Screen name="log-bottle" />
          <Stack.Screen name="log-breast-feeding" />
          <Stack.Screen name="log-pumping" />
          <Stack.Screen name="log-weigh-in" />
          <Stack.Screen name="feeding-schedule" />
          <Stack.Screen name="stash" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="this-device" />
          <Stack.Screen name="babies" />
          <Stack.Screen name="baby" />
          <Stack.Screen name="household" />
          <Stack.Screen name="caregiver" />
          <Stack.Screen name="account" />
        </Stack.Protected>
        <Stack.Protected guard={!is_signed_in} redirectTo="index">
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-up" />
          <Stack.Screen name="forgot-password" />
          <Stack.Screen name="check-your-email" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
