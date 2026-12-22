import { Children, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/** Buttons side by side, each as wide as the next. Those that do not fit go below. */
export function ButtonRow({ children }: { children: ReactNode }) {
  return (
    <View style={styles.row}>
      {Children.map(children, (child) => child && <View style={styles.place}>{child}</View>)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  place: { flexGrow: 1, flexBasis: 0, minWidth: 84 },
});
