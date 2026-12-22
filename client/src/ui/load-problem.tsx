import { StyleSheet, View } from 'react-native';

import { Button } from './button';
import { Problem } from './problem';

/** What went wrong with reading, and the way to read again. */
export function LoadProblem({ words, onRetry }: { words: string; onRetry: () => void }) {
  return (
    <View style={styles.problem}>
      <Problem words={words} />
      <Button label="Try again" tone="plain" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({ problem: { gap: 8 } });
