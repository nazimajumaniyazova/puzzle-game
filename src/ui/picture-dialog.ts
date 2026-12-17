import type { PictureChoice } from './pictures';
import { PICTURE_CHOICES, PICTURES, pictureUrl } from './pictures';

export interface PictureDialogActions {
  /** Applies at once, like the theme: trying pictures with the arrow keys loses nothing. */
  choose(picture: PictureChoice): void;
  showNumbers(on: boolean): void;
  /** Crops, shows and keeps the player's photo; resolves to a message for the player. */
  usePhoto(file: File): Promise<string>;
  /** Deletes the kept photo; resolves to a message for the player. */
  forgetPhoto(): Promise<string>;
}

interface PictureState {
  readonly picture: PictureChoice;
  readonly numbers: boolean;
  /** The player's photo as an object URL, when there is one. */
  readonly photo: string | undefined;
}

export interface PictureDialogView {
  readonly element: HTMLDialogElement;
  show(current: PictureState): void;
  /** Shows a change made while the dialog is open, such as a new or forgotten photo. */
  update(current: PictureState): void;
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
    if (preview !== '') image.src = preview;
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
 * Chooses what the tiles show, on a native modal `<dialog>`: numbers alone, a built-in painting or
 * the player's own photo, and whether a picture keeps the numbers on top. Radio buttons in one group, so the arrow keys
 * move between them.
 */
export function createPictureDialog(actions: PictureDialogActions): PictureDialogView {
  const element = create('dialog', 'dialog pictures');
  element.setAttribute('aria-labelledby', 'picture-title');

  const title = create('h2', 'dialog-title', 'Picture gallery');
  title.id = 'picture-title';

  const group = create('fieldset', 'picture-options');
  group.append(create('legend', '', 'The tiles show'));
  const choices = [
    option('none', 'Numbers only'),
    ...PICTURES.map(({ id, title: name, artist }) =>
      option(id, `${name}, ${artist}`, pictureUrl(id, 'thumb')),
    ),
  ];
  // The player's photo: offered once there is one, with the photo itself as the preview.
  const photoOption = option('photo', 'My photo', '');
  const photoPreview = photoOption.querySelector('img');
  group.append(...choices, photoOption);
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

  // A file input looks different in every browser; a button of ours opens it instead.
  const file = create('input');
  file.type = 'file';
  file.accept = 'image/*';
  file.hidden = true;
  const photoStatus = create('p', 'dialog-note');
  // Inside the dialog: the page behind a modal dialog is inert, so a notice there goes unheard.
  photoStatus.setAttribute('role', 'status');
  const say = (message: Promise<string>): void => {
    photoStatus.textContent = '';
    void message.then((text) => {
      photoStatus.textContent = text;
    });
  };
  const choosePhoto = create('button', 'button', 'Choose a photo');
  choosePhoto.type = 'button';
  choosePhoto.addEventListener('click', () => {
    file.click();
  });
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    // Cleared, so picking the same file again is still a change.
    file.value = '';
    if (chosen !== undefined) say(actions.usePhoto(chosen));
  });
  const forget = create('button', 'button', 'Forget my photo');
  forget.type = 'button';
  forget.addEventListener('click', () => {
    // The button hides once the photo is gone; focus moves to one that stays.
    choosePhoto.focus();
    say(actions.forgetPhoto());
  });
  const photoActions = create('div', 'dialog-actions');
  photoActions.append(choosePhoto, forget, file);
  const privacy = create(
    'p',
    'dialog-note',
    'Your photo stays on this device and is never uploaded. ' +
      'The game keeps the last one in this browser until you forget it.',
  );

  const form = create('form', 'dialog-actions');
  form.method = 'dialog';
  const close = create('button', 'button', 'Close');
  form.append(close);

  element.append(title, group, numbersLabel, note, photoActions, privacy, photoStatus, form);

  const update = (current: PictureState): void => {
    for (const radio of radios) radio.checked = radio.value === current.picture;
    numbers.checked = current.numbers;
    photoOption.hidden = current.photo === undefined;
    forget.hidden = current.photo === undefined;
    if (photoPreview !== null && current.photo !== undefined) photoPreview.src = current.photo;
  };

  return {
    element,
    update,
    show(current) {
      update(current);
      photoStatus.textContent = '';
      element.showModal();
      // Focus goes to the chosen option, where the arrow keys pick another.
      Array.from(radios)
        .find((radio) => radio.checked)
        ?.focus();
    },
  };
}
