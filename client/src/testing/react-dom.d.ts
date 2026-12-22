// react-dom ships no types of its own, and the tests need only this much of it.
declare module 'react-dom/server' {
  export function renderToStaticMarkup(node: import('react').ReactNode): string;
}

declare module 'react-dom/client' {
  export function createRoot(container: unknown): {
    render(node: import('react').ReactNode): void;
    unmount(): void;
  };
}
