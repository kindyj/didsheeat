/**
 * Stands in for `react-native` under tsconfig.test.json. It is react-native-web, which renders in
 * Node, except that `open-screen.tsx` can reach the controls on the page and the app's state.
 */
import { useEffect } from 'react';
import type { AppStateStatus, ModalProps, PressableProps, TextInputProps } from 'react-native';
import { Pressable as WebPressable, TextInput as WebTextInput } from 'react-native-web';

export * from 'react-native-web';

export const shown_buttons = new Set<PressableProps>();
export const shown_inputs = new Set<TextInputProps>();
export const app_state_listeners = new Set<(state: AppStateStatus) => void>();

/** Keeps the props of a control for as long as it is on the page as last rendered. */
function useShown<Props>(shown: Set<Props>, props: Props) {
  useEffect(() => {
    shown.add(props);
    return () => {
      shown.delete(props);
    };
  });
}

export function Pressable(props: PressableProps) {
  useShown(shown_buttons, props);
  return <WebPressable {...props} />;
}

export function TextInput(props: TextInputProps) {
  useShown(shown_inputs, props);
  return <WebTextInput {...props} />;
}

/** Draws nothing: react-native-web fetches a picture through the browser's `Image`. */
export function Image() {
  return null;
}

/** Shows what it holds where it stands: react-native-web puts it at the end of the browser's page. */
export function Modal({ visible = true, children }: ModalProps) {
  return visible ? children : null;
}

export const AppState = {
  currentState: 'active' as AppStateStatus,
  addEventListener(_event: 'change', listener: (state: AppStateStatus) => void) {
    app_state_listeners.add(listener);
    return { remove: () => app_state_listeners.delete(listener) };
  },
};
