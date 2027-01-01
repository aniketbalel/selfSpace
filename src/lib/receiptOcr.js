// Lightweight on-device Web receipt OCR helper using native Chromium TextDetector when available.
// Zero bundle bloat, zero external network requests, zero CSP changes.

export async function recognizeWebReceiptText(fileOrBlob) {
  if (!fileOrBlob || typeof window === 'undefined') return '';
  const TextDetectorCtor = window.TextDetector;
  if (typeof TextDetectorCtor !== 'function' || typeof createImageBitmap !== 'function') {
    return '';
  }
  let bitmap = null;
  try {
    bitmap = await createImageBitmap(fileOrBlob);
    const detector = new TextDetectorCtor();
    const blocks = await Promise.race([
      detector.detect(bitmap),
      new Promise((resolve) => setTimeout(() => resolve([]), 5000)),
    ]);
    if (!Array.isArray(blocks) || blocks.length === 0) return '';
    return blocks
      .map((b) => String(b?.rawValue || '').trim())
      .filter(Boolean)
      .join('\n');
  } catch {
    return '';
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      try {
        bitmap.close();
      } catch {
        // ignore
      }
    }
  }
}
