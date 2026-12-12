import type { PictureChoice } from './pictures';
import { PICTURE_CHOICES, PICTURES, pictureUrl } from './pictures';

export interface PictureDialogActions {
  /** Applies at once, like the theme: trying pictures with the arrow keys loses nothing. */
  choose(picture: PictureChoice): void;
  showNumbers(on: boolean): void;
}

export interface PictureDialogView {
  readonly element: HTMLDialogElement;
  show(current: { readonly picture: PictureChoice; readonly numbers: boolean }): void;
}

const create = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

/** A radio button with its label; the label holds an optional preview and the text. */
function option(value: PictureChoice, text: string, preview?: string): HTMLLabelElement {
  const label = create('label', 'picture-option');
  const radio = create('input');
  radio.type = 'radio';
  radio.name = 'picture';
  radio.value = value;
  label.append(radio);
  if (preview !== undefined) {
    const image = create('img', 'picture-thumb');
    image.src = preview;
    // The text next to it names the picture; the preview adds nothing for a screen reader.
    image.alt = '';
    image.width = 64;
    image.height = 64;
    // Lazy images in a closed dialog wait until it opens: a player who never looks pays nothing.
    image.loading = 'lazy';
    label.append(image);
  }
  label.append(create('span', '', text));
  return label;
}

/**
 * Chooses what the tiles show, on a native modal `<dialog>`: numbers alone or a built-in painting,
 * and whether a picture keeps the numbers on top. Radio buttons in one group, so the arrow keys
 * move between them.
 */
export function createPictureDialog(actions: PictureDialogActions): PictureDialogView {
  const element = create('dialog', 'dialog pictures');
  element.setAttribute('aria-labelledby', 'picture-title');

  const title = create('h2', 'dialog-title', 'Picture');
  title.id = 'picture-title';

  const group = create('fieldset', 'picture-options');
  group.append(create('legend', '', 'The tiles show'));
  const choices = [
    option('none', 'Numbers only'),
    ...PICTURES.map(({ id, title: name, artist }) =>
      option(id, `${name}, ${artist}`, pictureUrl(id, 'thumb')),
    ),
  ];
  group.append(...choices);
  const radios = group.querySelectorAll('input');
  group.addEventListener('change', () => {
    const checked = Array.from(radios).find((radio) => radio.checked)?.value;
    const picture = PICTURE_CHOICES.find((id) => id === checked);
    if (picture !== undefined) actions.choose(picture);
  });

  const numbersLabel = create('label', 'picture-numbers');
  const numbers = create('input');
  numbers.type = 'checkbox';
  numbers.addEventListener('change', () => {
    actions.showNumbers(numbers.checked);
  });
  numbersLabel.append(numbers, ' Show numbers on the picture');

  const note = create(
    'p',
    'dialog-note',
    'The paintings are in the public domain, from The Metropolitan Museum of Art.',
  );

  const form = create('form', 'dialog-actions');
  form.method = 'dialog';
  const close = create('button', 'button', 'Close');
  form.append(close);

  element.append(title, group, numbersLabel, note, form);

  return {
    element,
    show(current) {
      for (const radio of radios) radio.checked = radio.value === current.picture;
      numbers.checked = current.numbers;
      element.showModal();
      // Focus goes to the chosen option, where the arrow keys pick another.
      Array.from(radios)
        .find((radio) => radio.checked)
        ?.focus();
    },
  };
}
