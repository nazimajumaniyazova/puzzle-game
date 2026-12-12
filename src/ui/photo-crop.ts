/** A kept photo's side: sharp on an 8×8 board on a phone, and about 100–300 KB as a JPEG. */
const MAX_SIDE = 1024;
const JPEG_QUALITY = 0.85;

/**
 * The middle square of an image file, at most 1024 px a side, as a JPEG; undefined when the
 * browser cannot read the file as an image. All of it happens on the device. `createImageBitmap`
 * decodes the file and turns it upright from its EXIF orientation; JPEG, because Safari cannot
 * encode WebP.
 */
export async function squarePhoto(file: Blob): Promise<Blob | undefined> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return undefined;
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const size = Math.min(side, MAX_SIDE);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const left = (bitmap.width - side) / 2;
  const top = (bitmap.height - side) / 2;
  context?.drawImage(bitmap, left, top, side, side, 0, 0, size, size);
  bitmap.close();
  if (context === null) return undefined;
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve(blob ?? undefined);
      },
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}
