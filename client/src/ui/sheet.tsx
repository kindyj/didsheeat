import { Link, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { Button } from './button';
import { PressShield } from './press-shield';

interface SheetProps {
  title: string;
  is_open: boolean;
  /** `Done` where what was changed in the sheet is taken as it closes. */
  close_label?: string;
  onClose: () => void;
  children: ReactNode;
}

/** What a press brings up from the bottom, over the screen it belongs to. */
export function Sheet({ title, is_open, close_label = 'Close', onClose, children }: SheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      transparent
      animationType="fade"
      visible={is_open}
      onRequestClose={onClose}
      aria-label={title}
    >
      {/* A sheet is where the keyboard comes up, so all of it has to move. */}
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.scrim, { backgroundColor: theme.scrim }]}
      >
        {/*
         * The button does the same for whoever cannot see what is around the sheet. This is no Pressable:
         * one takes the focus as the sheet opens, on the web even with a tabIndex of -1.
         */}
        <View
          aria-hidden
          style={styles.around}
          onStartShouldSetResponder={() => true}
          onResponderRelease={onClose}
        />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          alwaysBounceVertical={false}
          style={[styles.sheet, { backgroundColor: theme.raised }]}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 12) + 4 },
          ]}
        >
          <View style={styles.column}>
            <View style={styles.top}>
              <Text
                accessibilityRole="header"
                aria-level={2}
                style={[styles.title, { color: theme.text }]}
              >
                {title}
              </Text>
              <Button label={close_label} tone="plain" onPress={onClose} />
            </View>
            {children}
          </View>
        </ScrollView>
        {/* The press that opened the sheet may be the first of two. */}
        <PressShield />
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface SheetLinkProps {
  href: Href;
  label: string;
  /** What is known already of where it leads, in small words below it. */
  details?: string[];
  /** Closes the sheet, which would otherwise stay over the screen the link opens. */
  onPress: () => void;
}

export function SheetLink({ href, label, details = [], onPress }: SheetLinkProps) {
  const theme = useTheme();
  return (
    <Link href={href} asChild onPress={onPress}>
      <Pressable style={styles.link}>
        <Text style={[styles.linkLabel, { color: theme.text }]}>{label}</Text>
        {details.map((detail) => (
          <Text key={detail} style={[styles.detail, { color: theme.quiet }]}>
            {detail}
          </Text>
        ))}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end' },
  around: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  sheet: {
    flexGrow: 0,
    flexShrink: 1,
    maxHeight: '92%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  content: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 16 },
  column: { width: '100%', maxWidth: 440 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 14 },
  title: { flex: 1, fontSize: 24, lineHeight: 32, fontWeight: '700' },
  link: { justifyContent: 'center', minHeight: 54, paddingVertical: 9 },
  linkLabel: { fontSize: 19, lineHeight: 26, fontWeight: '600' },
  detail: { fontSize: 15, lineHeight: 21 },
});
