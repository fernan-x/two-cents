import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/styles/theme.css'), 'utf8');
const [light, dark] = css.split('@media (prefers-color-scheme: dark)').map((block) =>
  Object.fromEntries([...block.split('@theme')[0].matchAll(/--c-([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]])),
);

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const surfaces = ['background', 'background-element', 'tint'];
/** Every text colour with every surface it is used on. */
const pairs: [string, string][] = [
  ...['text', 'muted-text', 'danger-text', 'success-text', 'info-text', 'primary-text', 'warning-text'].flatMap((c) =>
    surfaces.map((s): [string, string] => [c, s]),
  ),
  ['danger-text', 'danger-background'],
  ['success-text', 'success-background'],
  ['warning-text', 'warning-background'],
  ['info-text', 'info-background'],
  ['on-primary', 'primary'],
  ['on-hero', 'hero'],
  ...['blue', 'green', 'orange', 'purple', 'pink', 'teal', 'red', 'yellow'].map((c): [string, string] => ['on-avatar', `avatar-${c}`]),
];

describe.each([
  ['light', light],
  ['dark', dark],
])('%s colours', (_name, colors) => {
  it.each(pairs)('%s on %s reaches 4.5:1', (fg, bg) => {
    expect(contrast(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
