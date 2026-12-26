/** What is read of a request. An Express request is one. */
export interface Visitor {
  get(header: string): string | undefined;
  readonly socket: { readonly remoteAddress?: string | undefined };
}

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const IPV4_IN_IPV6 = /^::ffff:(?=\d+\.)/i;

/**
 * The network a request came from: an IPv4 address, or the first half of an IPv6 one, because a
 * single connection is given all the addresses that share it.
 */
export function visitorNetwork(visitor: Visitor, visitor_header?: string): string {
  const named = visitor_header && networkOf(visitor.get(visitor_header));
  return named || networkOf(visitor.socket.remoteAddress) || 'unknown';
}

function networkOf(address = ''): string | undefined {
  const plain = address.trim().replace(IPV4_IN_IPV6, '');
  if (IPV4.test(plain)) return plain;
  const canonical_url = plain.includes(':') && URL.parse(`http://[${plain}]`);
  if (!canonical_url) return undefined;

  const [start = '', end] = canonical_url.hostname.slice(1, -1).split('::');
  const groups = start.split(':').filter(Boolean);
  if (end !== undefined) {
    const end_groups = end.split(':').filter(Boolean);
    while (groups.length + end_groups.length < 8) groups.push('0');
    groups.push(...end_groups);
  }
  return groups.slice(0, 4).join(':');
}
