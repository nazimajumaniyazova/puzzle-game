import type { PuzzleState } from '../core/index';
import { encodePuzzle } from '../core/index';

/** A link to the page that starts `board`: `?p=<rows>x<cols>.<tiles>`, read by main.ts. */
export function puzzleLink(board: PuzzleState, page: string): string {
  const url = new URL(page);
  url.search = '';
  url.hash = '';
  url.searchParams.set('p', encodePuzzle(board));
  return url.href;
}

interface ShareContent {
  readonly title: string;
  readonly text?: string;
  readonly url: string;
}

/** What happened, for the message the page shows. */
export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

/** The two ways to pass something on; either may be missing in a browser. */
export interface ShareEnv {
  readonly share?: (content: ShareContent) => Promise<void>;
  readonly copy?: (text: string) => Promise<void>;
}

/** The browser's share sheet and clipboard, where it has them. */
export function browserShareEnv(): ShareEnv {
  // Both are missing in some browsers and outside a secure context, whatever the types say.
  const clipboard = navigator.clipboard as Clipboard | undefined;
  return {
    ...('share' in navigator ? { share: (content) => navigator.share(content) } : {}),
    ...(clipboard === undefined ? {} : { copy: (text) => clipboard.writeText(text) }),
  };
}

const isAbort = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'AbortError';

/**
 * Opens the share sheet where there is one, which is what phones expect; otherwise, or if the
 * sheet fails, copies the text and the link. Closing the sheet is the player's choice, so nothing
 * is copied then. Never throws: a browser that allows neither is an expected case.
 */
export async function share(content: ShareContent, env: ShareEnv): Promise<ShareOutcome> {
  if (env.share !== undefined) {
    try {
      await env.share(content);
      return 'shared';
    } catch (error) {
      if (isAbort(error)) return 'cancelled';
    }
  }
  if (env.copy === undefined) return 'failed';
  try {
    await env.copy(content.text === undefined ? content.url : `${content.text} ${content.url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}
