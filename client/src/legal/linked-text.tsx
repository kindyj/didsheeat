import { Link, type Href } from 'expo-router';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { CONTACT_EMAIL } from './document.ts';

const ADDRESSES: readonly { written: string; href: Href }[] = [
  { written: CONTACT_EMAIL, href: `mailto:${CONTACT_EMAIL}` },
  { written: 'didsheeat.com/privacy', href: '/privacy' },
  { written: 'github.com/kindyj/didsheeat', href: 'https://github.com/kindyj/didsheeat' },
];

// Splitting on a captured group keeps the addresses, at the odd places.
const ANY_ADDRESS = new RegExp(
  `(${ADDRESSES.map(({ written }) => written.replaceAll('.', '\\.')).join('|')})`,
);

interface LinkedTextProps {
  words: string;
  style: StyleProp<TextStyle>;
  link_style: TextStyle;
}

/** A paragraph in which every address it writes out can be tapped. */
export function LinkedText({ words, style, link_style }: LinkedTextProps) {
  return (
    <Text style={style}>
      {words.split(ANY_ADDRESS).map((part, index) => {
        const address = ADDRESSES.find(({ written }) => written === part);
        if (!address) return part;
        return (
          <Link key={index} href={address.href} style={link_style}>
            {part}
          </Link>
        );
      })}
    </Text>
  );
}
