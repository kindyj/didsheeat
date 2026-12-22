/**
 * Stands in for `react-native` under tsconfig.test.json. It is react-native-web, which renders in
 * Node, except that the controls of the page being rendered are kept for `open-screen.tsx` to use.
 */
import type { PressableProps, TextInputProps } from 'react-native';
import { Pressable as WebPressable, TextInput as WebTextInput } from 'react-native-web';

export * from 'react-native-web';

export const rendered_buttons: PressableProps[] = [];
export const rendered_inputs: TextInputProps[] = [];

export function Pressable(props: PressableProps) {
  rendered_buttons.push(props);
  return <WebPressable {...props} />;
}

export function TextInput(props: TextInputProps) {
  rendered_inputs.push(props);
  return <WebTextInput {...props} />;
}
