import { describe, expect, it } from 'vitest';

import { isEmbedded } from './embed';

describe('isEmbedded', () => {
  it('is false for a page of its own', () => {
    const page = {};
    expect(isEmbedded({ self: page, top: page })).toBe(false);
  });

  it("is true inside another site's frame", () => {
    expect(isEmbedded({ self: {}, top: {} })).toBe(true);
  });

  // A page whose frame was removed has no top window; it is not shown in anyone's frame either.
  it('is false without a top window', () => {
    expect(isEmbedded({ self: {}, top: null })).toBe(false);
  });
});
