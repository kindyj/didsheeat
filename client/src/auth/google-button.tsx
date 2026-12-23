import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Browser } from '@/browser';
import { useChoice, useServices } from '@/services';
import { Problem, useSend } from '@/ui';
import { leaveForGoogle } from './google-trip';

/** Google's own colours for its button, not the app's: https://developers.google.com/identity/branding-guidelines */
const COLORS = {
  dark: { fill: '#131314', line: '#8e918f', text: '#e3e3e3' },
  light: { fill: '#ffffff', line: '#747775', text: '#1f1f1f' },
};

type GoogleButtonLabel = 'Sign in with Google' | 'Sign up with Google';

/** Shown on the website, and only while the server has signing in with Google switched on. */
export function GoogleButton({ label }: { label: GoogleButtonLabel }) {
  const { api, browser } = useServices();
  const [client_id, setClientId] = useState<string | null>(null);

  useEffect(() => {
    if (!browser) return;
    // Without an answer there is no button, and the password still works.
    api.getGoogleSetup().then(
      (setup) => setClientId(setup.client_id),
      () => undefined,
    );
  }, [api, browser]);

  if (!browser || client_id === null) return null;
  return <LeavingButton label={label} browser={browser} client_id={client_id} />;
}

interface LeavingButtonProps {
  label: GoogleButtonLabel;
  browser: Browser;
  client_id: string;
}

function LeavingButton({ label, browser, client_id }: LeavingButtonProps) {
  const colors = COLORS[useChoice(useServices().theme_name)];
  const { is_sending, problem, send } = useSend();
  return (
    <View>
      <Problem words={problem} />
      <Pressable
        accessibilityRole="button"
        disabled={is_sending}
        onPress={() => send(() => leaveForGoogle(browser, client_id))}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.fill, borderColor: colors.line },
          pressed && styles.dimmed,
        ]}
      >
        <Image source={{ uri: '/google-g.png' }} alt="" style={styles.logo} />
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      </Pressable>
    </View>
  );
}

// Google's button is 40 high. This is the same one, 1.3 times the size, to match the app's own.
const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 13,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  dimmed: { opacity: 0.55 },
  logo: { width: 26, height: 26, resizeMode: 'contain' },
  label: { fontSize: 18, lineHeight: 26, fontWeight: '500' },
});
