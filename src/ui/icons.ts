import type { IconNode } from 'lucide';
import { createElement } from 'lucide';

/** Puts a decorative icon first in `target`: the control's text or aria-label already names it. */
export function addIcon(target: Element, symbol: IconNode): void {
  const svg = createElement(symbol);
  svg.setAttribute('aria-hidden', 'true');
  target.prepend(svg);
}
