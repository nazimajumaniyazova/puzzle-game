import { describe, expect, it } from 'vitest';

import { keyCommand, swipeDirection } from './input-map';

const key = (
  key: string,
  mods: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>> = {},
) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('keyCommand', () => {
  // An arrow names the direction the tile travels, as in the 2022 game: ArrowUp lifts the tile
  // below the blank.
  it.each([
    ['ArrowUp', 'up'],
    ['ArrowDown', 'down'],
    ['ArrowLeft', 'left'],
    ['ArrowRight', 'right'],
    ['w', 'up'],
    ['W', 'up'],
    ['a', 'left'],
    ['s', 'down'],
    ['d', 'right'],
  ] as const)('%s slides a tile %s', (name, direction) => {
    expect(keyCommand(key(name))).toEqual({ type: 'slide', direction });
  });

  it.each([
    ['Ctrl+Z', key('z', { ctrlKey: true }), 'undo'],
    ['Cmd+Z', key('z', { metaKey: true }), 'undo'],
    ['Ctrl+Shift+Z', key('Z', { ctrlKey: true, shiftKey: true }), 'redo'],
    ['Cmd+Shift+Z', key('z', { metaKey: true, shiftKey: true }), 'redo'],
    ['Ctrl+Y', key('y', { ctrlKey: true }), 'redo'],
    ['H', key('h'), 'hint'],
    ['Shift+H', key('H', { shiftKey: true }), 'hint'],
  ] as const)('%s is %s', (_, event, type) => {
    expect(keyCommand(event)).toEqual({ type });
  });

  // Browser and system shortcuts such as Ctrl+W or Alt+ArrowLeft must keep working.
  it.each([
    ['Ctrl+W', key('w', { ctrlKey: true })],
    ['Alt+ArrowLeft', key('ArrowLeft', { altKey: true })],
    ['Ctrl+ArrowUp', key('ArrowUp', { ctrlKey: true })],
    ['Z alone', key('z')],
    ['Enter', key('Enter')],
    ['Alt+Ctrl+Z', key('z', { ctrlKey: true, altKey: true })],
    ['Ctrl+H', key('h', { ctrlKey: true })],
  ])('ignores %s', (_, event) => {
    expect(keyCommand(event)).toBeNull();
  });
});

describe('swipeDirection', () => {
  it.each([
    [40, 0, 'right'],
    [-40, 5, 'left'],
    [3, 40, 'down'],
    [0, -40, 'up'],
  ] as const)('a drag of (%i, %i) slides a tile %s', (dx, dy, direction) => {
    expect(swipeDirection(dx, dy, 24)).toBe(direction);
  });

  // A short drag is a tap or a shaky click, not a swipe.
  it('ignores a drag shorter than the threshold', () => {
    expect(swipeDirection(20, 10, 24)).toBeNull();
  });

  // Exactly diagonal: no axis wins, so guessing would move the wrong tile half the time.
  it('ignores a drag with no main axis', () => {
    expect(swipeDirection(30, -30, 24)).toBeNull();
  });
});
