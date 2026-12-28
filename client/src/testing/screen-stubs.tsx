/**
 * Stands in, under tsconfig.test.json, for the packages a screen imports that only run inside an
 * app. React Native itself is replaced there by `react-native.tsx`.
 */
import { isValidElement, useEffect, useSyncExternalStore, type ReactNode } from 'react';

interface LinkProps {
  href: string;
  asChild?: boolean;
  children: ReactNode;
}

/** Like the router's, it cannot take an array of styles from the child it makes a link of. */
export function Link({ href, asChild = false, children }: LinkProps) {
  if (asChild && isValidElement<{ style?: unknown }>(children)) {
    if (Array.isArray(children.props.style)) throw new Error('The style of a link is one object.');
  }
  return <a href={href}>{children}</a>;
}

/** The address's parameters and the screen's focus, for a test to set, and where it asked to go. */
export const router_stub = {
  params: {} as Record<string, string | undefined>,
  visited: [] as string[],
  listeners: new Set<() => void>(),
  /** Whether the screen is the one shown, rather than behind another. */
  is_focused: true,
  /** Whether it was shown without `useFocusEffect` hearing of it. See `useFocusEffect` below. */
  is_focus_unheard: false,
  setParams(params: Record<string, string | undefined>) {
    router_stub.params = params;
    for (const listener of router_stub.listeners) listener();
  },
  setFocused(is_focused: boolean, is_focus_unheard = false) {
    Object.assign(router_stub, { is_focused, is_focus_unheard });
    for (const listener of router_stub.listeners) listener();
  },
};

function subscribe(listener: () => void) {
  router_stub.listeners.add(listener);
  return () => {
    router_stub.listeners.delete(listener);
  };
}

export function useLocalSearchParams() {
  const getParams = () => router_stub.params;
  return useSyncExternalStore(subscribe, getParams, getParams);
}

export function useIsFocused() {
  const isFocused = () => router_stub.is_focused;
  return useSyncExternalStore(subscribe, isFocused, isFocused);
}

/**
 * Runs while the screen is focused, except when a `Stack.Protected` guard has just brought it back.
 * The router (expo-router 58.1) then sends the focus event before this has subscribed to it, and
 * still names the old screen when asked, so the effect waits for the next focus.
 */
export function useFocusEffect(effect: () => void | (() => void)) {
  const is_focused = useIsFocused();
  useEffect(() => {
    if (is_focused && !router_stub.is_focus_unheard) return effect();
  }, [effect, is_focused]);
}

const router = {
  setParams: (params: Record<string, string | undefined>) =>
    router_stub.setParams({ ...router_stub.params, ...params }),
  push: (href: string) => router_stub.visited.push(`push ${href}`),
  dismissTo: (href: string) => router_stub.visited.push(`dismissTo ${href}`),
  replace: (href: string) => router_stub.visited.push(`replace ${href}`),
};

export function useRouter() {
  return router;
}

/** Shows the names of the screens that can be reached, and where the others lead. */
export function Stack({ children }: { children: ReactNode }) {
  return <ul>{children}</ul>;
}

Stack.Screen = function Screen({ name }: { name: string }) {
  return <li>{name}</li>;
};

Stack.Protected = function Protected({
  guard,
  redirectTo,
  children,
}: {
  guard: boolean;
  redirectTo: string;
  children: ReactNode;
}) {
  return guard ? children : <li>blocked, go to {redirectTo}</li>;
};

export function StatusBar() {
  return null;
}

export function useSafeAreaInsets() {
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

export const DarkTheme = { colors: {} };
export const DefaultTheme = { colors: {} };

/** The background the router was last told to paint behind its screens. */
export const router_background = { color: '' };

export function ThemeProvider({
  value,
  children,
}: {
  value: { colors: { background: string } };
  children: ReactNode;
}) {
  useEffect(() => {
    router_background.color = value.colors.background;
  });
  return children;
}
