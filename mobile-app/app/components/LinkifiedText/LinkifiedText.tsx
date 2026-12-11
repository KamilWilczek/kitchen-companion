import React from 'react';
import { Linking, StyleProp, Text, TextStyle } from 'react-native';
import { colors } from '@app/styles/colors';

// Matches http(s):// links and bare www. links up to the next whitespace.
const URL_RE = /(?:https?:\/\/|www\.)[^\s]+/gi;
// Punctuation that usually ends a sentence rather than belonging to the URL.
const TRAILING_PUNCT_RE = /[.,;:!?)\]}'"]+$/;

type Part = { text: string; url?: string };

export function splitLinks(text: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_RE)) {
    const start = match.index ?? 0;
    const raw = match[0];
    const trailing = raw.match(TRAILING_PUNCT_RE)?.[0] ?? '';
    const link = raw.slice(0, raw.length - trailing.length);
    if (!link) continue;

    if (start > last) parts.push({ text: text.slice(last, start) });
    const url = /^https?:\/\//i.test(link) ? link : `https://${link}`;
    parts.push({ text: link, url });
    last = start + link.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

type Props = {
  children: string;
  style?: StyleProp<TextStyle>;
  linkStyle?: StyleProp<TextStyle>;
};

/** Renders text with every URL inside it tappable; line breaks are kept. */
export default function LinkifiedText({ children, style, linkStyle }: Props) {
  return (
    <Text style={style}>
      {splitLinks(children).map((part, i) =>
        part.url ? (
          <Text
            key={i}
            style={[{ color: colors.link, textDecorationLine: 'underline' }, linkStyle]}
            onPress={() => Linking.openURL(part.url!)}
            suppressHighlighting
          >
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </Text>
  );
}
