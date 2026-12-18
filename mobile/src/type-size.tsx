// How words follow the iPhone's text size. Reading text grows all the way. Headings
// start large, so they grow less, and no size ever splits a word or runs off screen.
import { Text, type TextProps } from "react-native";

export const READING = 2.6; // the most that text you read grows

// How much words set at this size may grow. 56 points is as large as a heading gets.
export const growth = (size: number) => Math.min(READING, Math.max(1, 56 / size));
export const grown = (size: number, scale: number, cap = growth(size)) => size * Math.min(scale, cap);

// Hanken Grotesk's own widths, in ems, close enough for the system font too.
const WIDTHS: [string, number][] = [[" .,'’!iIjl:;|", 0.25], ["-frt()", 0.37], ["“”cgsz?", 0.5], ["mwMW", 0.86], ["ACDGHKNOQUVX", 0.7]];
const em = (words: string) => [...words].reduce((n, ch) => n + (WIDTHS.find(([set]) => set.includes(ch))?.[1] ?? 0.56), 0);

// The largest size, up to this one, where the longest word still fits across.
export function fitWord(words: string, px: number, width: number) {
  const longest = Math.max(...words.split(/\s+/).map(em), 0.1);
  return Math.min(px, (width * 0.92) / longest);
}

// The largest size, up to this one, where it stays on one line.
export const fitLine = (words: string, px: number, width: number) => Math.min(px, width / Math.max(0.1, em(words)));

// Lines broken by hand only make sense while each one fits. Once they'd wrap, let it flow.
export const flow = (words: string, px: number, width: number) =>
  words.split("\n").some((line) => em(line) * px > width) ? words.replace(/\n/g, " ") : words;

function rows(words: string, px: number, width: number) {
  let n = 0;
  for (const line of words.split("\n")) {
    let x = 0;
    n += 1;
    for (const word of line.split(" ")) {
      const w = em(word) * px;
      if (x && x + w > width) {
        n += 1;
        x = 0;
      }
      x += w + 0.25 * px;
    }
  }
  return n;
}

// The largest size, up to this one, where all of it fits in a space that can't grow.
export function fitSize(words: string, want: number, width: number, height: number, leading = 1.22) {
  let px = fitWord(words, want, width);
  while (px > 15 && rows(words, px, width) * px * leading > height) px -= 1;
  return px;
}

// Text that follows the phone's text size as far as reading text goes.
export function Words(props: TextProps) {
  return <Text maxFontSizeMultiplier={READING} {...props} />;
}
