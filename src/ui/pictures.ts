/**
 * The built-in pictures: public domain paintings from The Met's Open Access collection (CC0),
 * cropped square and scaled to 1024 px. ASSETS.md names the source of each file.
 */
export const PICTURES = [
  { id: 'great-wave', title: 'The Great Wave', artist: 'Katsushika Hokusai' },
  { id: 'wheat-field', title: 'Wheat Field with Cypresses', artist: 'Vincent van Gogh' },
  { id: 'irises', title: 'Irises', artist: 'Vincent van Gogh' },
  { id: 'boating', title: 'Boating', artist: 'Édouard Manet' },
] as const;

export type PictureId = (typeof PICTURES)[number]['id'];

/** What the tiles show: their numbers alone, a built-in picture or the player's own photo. */
export type PictureChoice = 'none' | PictureId | 'photo';

export const PICTURE_CHOICES: readonly PictureChoice[] = [
  'none',
  ...PICTURES.map(({ id }) => id),
  'photo',
];

/**
 * Where a built-in picture, or its small preview for the chooser, is served from: public/pictures,
 * relative to the page, which Vite's `base` puts under /puzzle-game/ on GitHub Pages.
 */
export const pictureUrl = (id: PictureId, size: 'full' | 'thumb' = 'full'): string =>
  `pictures/${id}${size === 'thumb' ? '-thumb' : ''}.webp`;
