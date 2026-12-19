/**
 * Shrinks photos in the browser before they are uploaded to Supabase Storage.
 * Game screenshots arrive as 2–4 MB PNGs; as WebP at the size the portal shows them they are
 * usually a tenth of that, which saves storage, upload time and every later download.
 * PDFs, DOCX and anything the browser cannot re-encode are returned unchanged, and so is any
 * image that would not get smaller, so calling this is always safe.
 */
export type CompressOptions = {
  /** Longest side in px after resizing. */
  maxSide?: number;
  /** WebP quality, 0–1. */
  quality?: number;
  /** Images already within maxSide and under this size are left alone. */
  minBytes?: number;
};

const compressible = ['image/png', 'image/jpeg', 'image/webp'];

export async function compressImage(file: File, {maxSide = 1920, quality = 0.85, minBytes = 300 * 1024}: CompressOptions = {}): Promise<File> {
  if (!compressible.includes(file.type) || typeof createImageBitmap !== 'function') return file;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < minBytes) return file;
    const width = Math.max(1, Math.round(bitmap.width * scale)), height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', quality));
    // Browsers without WebP encoding fall back to PNG: keep the original then.
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', {type: 'image/webp', lastModified: file.lastModified});
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

export function compressImages(files: File[], options?: CompressOptions) {
  return Promise.all(files.map(file => compressImage(file, options)));
}
