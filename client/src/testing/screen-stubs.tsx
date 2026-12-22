/**
 * Stands in, under tsconfig.test.json, for the packages a screen imports that only run inside an
 * app. React Native itself is replaced there by `react-native.tsx`.
 */
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';

export function Link({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href}>{children}</a>;
}

/** The address's parameters, for a test to set, and where a screen asked to go. */
export const router_stub = {
  params: {} as Record<string, string | undefined>,
  visited: [] as string[],
  listeners: new Set<() => void>(),
  setParams(params: Record<string, string | undefined>) {
    router_stub.params = params;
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

/** A screen under test is always the focused one. */
export function useFocusEffect(effect: () => void | (() => void)) {
  useEffect(effect, [effect]);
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
