import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

/**
 * WCAG AA contrast for both themes, read straight from tokens.css, so a changed color cannot slip
 * below the limit unnoticed. Every color token is `light-dark(<light>, <dark>)` with hex values.
 */
const css = readFileSync(new URL('tokens.css', import.meta.url), 'utf8');

const TOKEN = /--(color-[\w-]+):\s*light-dark\(\s*(#[\da-f]{3,6})\s*,\s*(#[\da-f]{3,6})\s*\)/gi;
const tokens = new Map(
  Array.from(css.matchAll(TOKEN), ([, name = '', light = '', dark = '']) => [
    name,
    { light, dark },
  ]),
);

/** Relative luminance of a hex color, as WCAG 2 defines it. */
function luminance(hex: string): number {
  const digits = hex.slice(1);
  const full = digits.length === 3 ? digits.replace(/./g, '$&$&') : digits;
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => {
    const channel = parseInt(full.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const color = (name: string, theme: 'light' | 'dark'): string => {
  const token = tokens.get(name);
  if (token === undefined) throw new Error(`tokens.css has no light-dark() token --${name}`);
  return token[theme];
};

// Text needs 4.5:1. Focus outlines are not text; they need 3:1 against what they sit on.
const PAIRS: readonly (readonly [string, string, number])[] = [
  ['color-text', 'color-bg', 4.5],
  ['color-text', 'color-board', 4.5],
  ['color-tile-text', 'color-tile', 4.5],
  ['color-picture-text', 'color-picture-halo', 4.5],
  ['color-button-text', 'color-button', 4.5],
  ['color-button-text', 'color-board', 4.5],
  ['color-focus', 'color-bg', 3],
  ['color-focus', 'color-board', 3],
];

describe.each(['light', 'dark'] as const)('the %s theme', (theme) => {
  it.each(PAIRS)('has enough contrast for --%s on --%s', (fg, bg, min) => {
    expect(contrast(color(fg, theme), color(bg, theme))).toBeGreaterThanOrEqual(min);
  });
});

describe('contrast', () => {
  it('matches known WCAG values', () => {
    expect(contrast('#000', '#fff')).toBeCloseTo(21);
    expect(contrast('#777', '#fff')).toBeCloseTo(4.48, 2);
  });
});
