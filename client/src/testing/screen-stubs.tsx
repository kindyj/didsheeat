/**
 * Stands in, under tsconfig.test.json, for the packages a screen imports that only run inside an
 * app. React Native itself is replaced there by react-native-web, which renders in Node.
 */
import type { ReactNode } from 'react';

export function Link({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href}>{children}</a>;
}

export function StatusBar() {
  return null;
}

export function useSafeAreaInsets() {
  return { top: 0, right: 0, bottom: 0, left: 0 };
}
