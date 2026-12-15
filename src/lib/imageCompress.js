// Client-side WhatsApp-style image compressor + HEIC/HEIF converter.
// Runs 100% in the browser (works offline with IndexedDB and avoids Vercel's 4.5MB serverless body limit).

const HEIC_EXT_RE = /\.(heic|heif)$/i;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|bmp|avif|heic|heif)$/i;

export function isHeicFile(name = '', mime = '') {
  const m = String(mime || '').toLowerCase();
  const n = String(name || '');
  return m.includes('heic') || m.includes('heif') || HEIC_EXT_RE.test(n);
}

export function isCompressibleImage(file) {
  if (!file) return false;
  const mime = String(file.type || '').toLowerCase();
  const name = String(file.name || '');
  // Skip SVG (executable) and GIF (preserve animations)
  if (mime.includes('svg') || /\.svg$/i.test(name)) return false;
  if (mime === 'image/gif' || /\.gif$/i.test(name)) return false;
  if (isHeicFile(name, mime)) return true;
  if (mime.startsWith('image/')) return true;
  return IMAGE_EXT_RE.test(name);
}

export function replaceFileExt(filename = 'photo.jpg', newExt = '.webp') {
  const clean = String(filename || 'photo').trim();
  const dot = clean.lastIndexOf('.');
  const base = dot > 0 ? clean.slice(0, dot) : clean;
  return `${base}${newExt}`;
}

export async function convertHeicBlobToJpeg(blob, quality = 0.86) {
  const mod = await import('heic2any');
  const heic2any = mod.default || mod;
  const converted = await heic2any({
    blob,
    toType: 'image/jpeg',
    quality,
  });
  return Array.isArray(converted) ? converted[0] : converted;
}

function decodeBlobToImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => {},
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image'));
    };
    img.src = url;
  });
}

async function decodeImageSource(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close?.(),
      };
    } catch {
      // Fall back to HTMLImageElement
    }
  }
  return decodeBlobToImage(blob);
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

export async function compressImageFile(
  file,
  { maxDimension = 1600, quality = 0.8 } = {}
) {
  const originalSize = Number(file?.size || 0);
  if (!isCompressibleImage(file)) {
    return {
      file,
      compressed: false,
      convertedFromHeic: false,
      originalSize,
      finalSize: originalSize,
    };
  }

  let workingBlob = file;
  let convertedFromHeic = false;

  if (isHeicFile(file.name, file.type)) {
    try {
      workingBlob = await convertHeicBlobToJpeg(file, 0.88);
      convertedFromHeic = true;
    } catch {
      // If HEIC decoder fails, return original file so upload isn't blocked
      return {
        file,
        compressed: false,
        convertedFromHeic: false,
        originalSize,
        finalSize: originalSize,
      };
    }
  }

  try {
    const decoded = await decodeImageSource(workingBlob);
    try {
      const { width, height } = decoded;
      if (!width || !height) {
        return {
          file,
          compressed: false,
          convertedFromHeic,
          originalSize,
          finalSize: originalSize,
        };
      }

      const scale = Math.min(1, maxDimension / Math.max(width, height));
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context unavailable');
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.source, 0, 0, targetW, targetH);

      // Prefer WebP (smaller like Sharp/WhatsApp), fallback to JPEG
      let outBlob = await canvasToBlob(canvas, 'image/webp', quality);
      let outMime = 'image/webp';
      let outExt = '.webp';
      if (!outBlob || outBlob.type !== 'image/webp') {
        outBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
        outMime = 'image/jpeg';
        outExt = '.jpg';
      }

      if (!outBlob) {
        throw new Error('Canvas compression returned empty blob');
      }

      // If not HEIC and the compressed output is actually larger than original, keep original
      if (!convertedFromHeic && outBlob.size >= originalSize) {
        return {
          file,
          compressed: false,
          convertedFromHeic: false,
          originalSize,
          finalSize: originalSize,
          width,
          height,
        };
      }

      const nextName = replaceFileExt(file.name || 'image', outExt);
      const outFile = new File([outBlob], nextName, {
        type: outMime,
        lastModified: Date.now(),
      });

      return {
        file: outFile,
        compressed: true,
        convertedFromHeic,
        originalSize,
        finalSize: outFile.size,
        width: targetW,
        height: targetH,
      };
    } finally {
      decoded.cleanup();
    }
  } catch {
    if (convertedFromHeic && workingBlob instanceof Blob) {
      const fallbackFile = new File([workingBlob], replaceFileExt(file.name || 'photo', '.jpg'), {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });
      return {
        file: fallbackFile,
        compressed: true,
        convertedFromHeic: true,
        originalSize,
        finalSize: fallbackFile.size,
      };
    }
    return {
      file,
      compressed: false,
      convertedFromHeic: false,
      originalSize,
      finalSize: originalSize,
    };
  }
}
