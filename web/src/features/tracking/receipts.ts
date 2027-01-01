const MAX_SIDE = 1600;

/** Largest size that fits, never enlarged. */
export function fit(width: number, height: number): { width: number; height: number } {
  const ratio = Math.min(1, MAX_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

/**
 * A receipt ready to send (spec 004 R10): 1600 px at most, JPEG 0.7. Drawing it again drops the
 * photo's metadata, its location included. Rejects when the browser cannot read the image.
 */
export async function readReceipt(file: Blob): Promise<ArrayBuffer> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const canvas = document.createElement('canvas');
  try {
    Object.assign(canvas, fit(image.width, image.height));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas');
    // JPEG has no transparency: it would turn black.
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  } finally {
    image.close();
  }
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.7));
  if (!jpeg) throw new Error('Not encoded');
  return jpeg.arrayBuffer();
}
