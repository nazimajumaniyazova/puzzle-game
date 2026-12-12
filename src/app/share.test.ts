import { describe, expect, it, vi } from 'vitest';

import { createRng, createShuffled, decodePuzzle } from '../core/index';
import { puzzleLink, share } from './share';

const PAGE = 'https://example.com/puzzle-game/';
const LINK = { title: 'Sliding Puzzle', url: `${PAGE}?p=3x3.BCDEFGAHI` };

const domError = (name: string): DOMException => new DOMException(name, name);

describe('puzzleLink', () => {
  it('links to the page with the board in ?p=', () => {
    const board = { rows: 3, cols: 3, tiles: [1, 2, 3, 4, 5, 6, 0, 7, 8] };
    expect(puzzleLink(board, PAGE)).toBe(`${PAGE}?p=3x3.BCDEFGAHI`);
  });

  it('drops the query and the hash the page had', () => {
    const board = { rows: 3, cols: 3, tiles: [1, 2, 3, 4, 5, 6, 0, 7, 8] };
    expect(puzzleLink(board, `${PAGE}?p=2x2.ABCD&x=1#top`)).toBe(`${PAGE}?p=3x3.BCDEFGAHI`);
  });

  it('gives a link that decodes to the same board, on every size', () => {
    for (let size = 3; size <= 8; size++) {
      const board = createShuffled(size, size, createRng(`share-${String(size)}`));
      const text = new URL(puzzleLink(board, PAGE)).searchParams.get('p') ?? '';
      expect(decodePuzzle(text)).toEqual({ ok: true, state: board });
    }
  });
});

describe('share', () => {
  it('uses the Web Share API when the browser has it', async () => {
    const send = vi.fn(() => Promise.resolve());
    const copy = vi.fn(() => Promise.resolve());
    expect(await share(LINK, { share: send, copy })).toBe('shared');
    expect(send).toHaveBeenCalledWith(LINK);
    expect(copy).not.toHaveBeenCalled();
  });

  it('copies the link when there is no Web Share API', async () => {
    const copy = vi.fn(() => Promise.resolve());
    expect(await share(LINK, { copy })).toBe('copied');
    expect(copy).toHaveBeenCalledWith(LINK.url);
  });

  it('copies the text and the link together when there are both', async () => {
    const copy = vi.fn(() => Promise.resolve());
    await share({ ...LINK, text: 'Daily 2026-12-01: 1:23' }, { copy });
    expect(copy).toHaveBeenCalledWith(`Daily 2026-12-01: 1:23 ${LINK.url}`);
  });

  // Closing the share sheet is the player's choice; copying behind their back would surprise.
  it('does nothing more when the player closes the share sheet', async () => {
    const copy = vi.fn(() => Promise.resolve());
    const send = () => Promise.reject(domError('AbortError'));
    expect(await share(LINK, { share: send, copy })).toBe('cancelled');
    expect(copy).not.toHaveBeenCalled();
  });

  it('falls back to copying when the share sheet fails', async () => {
    const copy = vi.fn(() => Promise.resolve());
    const send = () => Promise.reject(domError('NotAllowedError'));
    expect(await share(LINK, { share: send, copy })).toBe('copied');
  });

  it('reports a failure, without throwing, when nothing works', async () => {
    const copy = () => Promise.reject(domError('NotAllowedError'));
    expect(await share(LINK, { copy })).toBe('failed');
    expect(await share(LINK, {})).toBe('failed');
  });
});
