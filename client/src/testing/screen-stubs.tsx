/**
 * Stands in, under tsconfig.test.json, for the packages a screen imports that only run inside an
 * app. React Native itself is replaced there by `react-native.tsx`.
 */
import type { ReactNode } from 'react';

export function Link({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href}>{children}</a>;
}

/** The address's parameters, for a test to set, what runs on focus, and where a screen went. */
export const router_stub: {
  params: Record<string, string | undefined>;
  focus_effects: (() => void)[];
  visited: string[];
} = {
  params: {},
  focus_effects: [],
  visited: [],
};

export function useLocalSearchParams() {
  return router_stub.params;
}

export function useFocusEffect(effect: () => void) {
  router_stub.focus_effects.push(effect);
}

export function useRouter() {
  return {
    setParams: (params: Record<string, string | undefined>) =>
      Object.assign(router_stub.params, params),
    push: (href: string) => router_stub.visited.push(`push ${href}`),
    replace: (href: string) => router_stub.visited.push(`replace ${href}`),
  };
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
