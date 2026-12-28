import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useServices } from '@/services';

/** Longer than between the two presses of a double press, and less than it takes to read and aim. */
const SHIELD_MS = 500;

/**
 * Lies over what has just come under the finger, and takes the second of two quick presses in its
 * place. It goes by itself. Put it last, so that it is on top, and give it a key to have it again.
 */
export function PressShield() {
  const { device } = useServices();
  const [is_up, setIsUp] = useState(true);
  useEffect(() => {
    const stop = device.every(SHIELD_MS, () => {
      stop();
      setIsUp(false);
    });
    return stop;
  }, [device]);
  if (!is_up) return null;
  return (
    <View
      aria-hidden
      testID="press-shield"
      style={styles.shield}
      onStartShouldSetResponder={() => true}
    />
  );
}

const styles = StyleSheet.create({
  shield: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
});
