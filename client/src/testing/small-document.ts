/**
 * As much of a browser's document as React needs to put a screen on a page and change it. It has
 * no layout, styles or events: a test works a screen through the props of its controls.
 */
class SmallNode {
  childNodes: SmallNode[] = [];
  attributes = new Map<string, string>();
  parentNode: SmallNode | null = null;
  style = { setProperty: () => undefined };
  namespaceURI = 'http://www.w3.org/1999/xhtml';
  nodeType: number;
  nodeName: string;
  nodeValue: string;
  ownerDocument: unknown;

  constructor(nodeType: number, nodeName: string, nodeValue = '') {
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.nodeValue = nodeValue;
    this.ownerDocument = small_document;
  }

  get tagName() {
    return this.nodeName;
  }
  get firstChild(): SmallNode | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): SmallNode | null {
    return this.childNodes.at(-1) ?? null;
  }
  get textContent(): string {
    return this.nodeValue + this.childNodes.map(({ textContent }) => textContent).join(' ');
  }
  set textContent(text: string) {
    this.childNodes = text === '' ? [] : [new SmallNode(3, '#text', text)];
  }

  /** Every link in it, by its words. */
  get links(): { label: string; href: string | undefined }[] {
    if (this.nodeName === 'A')
      return [{ label: this.textContent, href: this.attributes.get('href') }];
    return this.childNodes.flatMap(({ links }) => links);
  }

  appendChild(child: SmallNode) {
    return this.insertBefore(child, null);
  }
  insertBefore(child: SmallNode, next: SmallNode | null) {
    child.parentNode?.removeChild(child);
    child.parentNode = this;
    const index = next ? this.childNodes.indexOf(next) : this.childNodes.length;
    this.childNodes.splice(index, 0, child);
    return child;
  }
  removeChild(child: SmallNode) {
    this.childNodes.splice(this.childNodes.indexOf(child), 1);
    child.parentNode = null;
    return child;
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  addEventListener() {}
  removeEventListener() {}
}

class SmallFrame {}

const small_document = {
  nodeType: 9,
  activeElement: null,
  /** The page's own element, whose background shows around the app. */
  documentElement: { style: { backgroundColor: '', colorScheme: '' } },
  /** The page's `theme-color`, the one tag of its head that the app changes. */
  theme_color: {
    content: '',
    setAttribute(_name: 'content', color: string) {
      this.content = color;
    },
  },
  querySelector: (selector: string) =>
    selector === 'meta[name="theme-color"]' ? small_document.theme_color : null,
  createElement: (name: string) => new SmallNode(1, name.toUpperCase()),
  createTextNode: (text: string) => new SmallNode(3, '#text', text),
  addEventListener: () => undefined,
  defaultView: { HTMLIFrameElement: SmallFrame, getSelection: () => null },
};

/** The colour the page last gave the browser's own bar. */
export const themeColor = () => small_document.theme_color.content;

/** An empty element to put a screen in. */
export function smallContainer() {
  const small_window = {
    document: small_document,
    ...small_document.defaultView,
    event: undefined,
  };
  Object.assign(globalThis, { window: small_window, document: small_document });
  return small_document.createElement('div');
}
