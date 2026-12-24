import { Capacitor, registerPlugin } from '@capacitor/core';
import { compressImageFile } from './imageCompress.js';

const TaskChatShare = registerPlugin('TaskChatShare');

function isNativeAndroid() {
  try {
    return Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function formatSharedText(payload) {
  const subject = String(payload?.subject || '').trim();
  const text = String(payload?.text || '').trim();
  if (!subject && !text) return '';
  if (!subject) return text;
  if (!text) return subject;
  if (text.toLowerCase().includes(subject.toLowerCase())) return text;
  return `${subject}\n${text}`;
}

function normalizeSharePayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const subject = String(raw.subject || '').trim();
  const text = String(raw.text || '').trim();
  const files = Array.isArray(raw.files) ? raw.files.filter((f) => f && f.id) : [];
  if (!subject && !text && files.length === 0) return null;
  return { subject, text, files };
}

function base64ToFile(base64, name, mime) {
  const binStr = atob(base64);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mime || 'image/jpeg' });
  return new File([blob], name || 'shared_photo.jpg', {
    type: mime || 'image/jpeg',
    lastModified: Date.now(),
  });
}

export async function hydrateSharedFiles(rawFiles = []) {
  if (!isNativeAndroid() || !Array.isArray(rawFiles) || rawFiles.length === 0) return [];
  const results = [];
  for (const item of rawFiles) {
    if (!item?.id) continue;
    try {
      const res = await TaskChatShare.readSharedFile({ id: item.id });
      if (!res?.base64) continue;
      const rawFile = base64ToFile(res.base64, res.name || item.name, res.mime || item.mime);
      const comp = await compressImageFile(rawFile, { maxDimension: 1600, quality: 0.8 });
      const finalFile = comp?.file || rawFile;
      results.push({
        id: item.id,
        file: finalFile,
        name: finalFile.name || item.name || 'shared_photo.jpg',
        originalSize: comp?.originalSize || rawFile.size,
        finalSize: comp?.finalSize || finalFile.size,
        compressed: Boolean(comp?.compressed && comp.originalSize > comp.finalSize),
        previewUrl: URL.createObjectURL(finalFile),
      });
    } catch {
      // skip unreadable shared item without blocking others
    }
  }
  return results;
}

export async function discardNativeSharedFiles(rawFiles = []) {
  if (!isNativeAndroid() || !Array.isArray(rawFiles) || rawFiles.length === 0) return;
  const ids = rawFiles.map((f) => f?.id).filter(Boolean);
  if (ids.length === 0) return;
  try {
    await TaskChatShare.discardSharedFiles({ ids });
  } catch {
    // ignore cleanup failures
  }
}

export async function drainPendingNativeShare() {
  if (!isNativeAndroid()) return null;
  try {
    const res = await TaskChatShare.drainPendingShare();
    return normalizeSharePayload(res?.share);
  } catch {
    return null;
  }
}

export function subscribeNativeShare(onShare) {
  if (!isNativeAndroid() || typeof onShare !== 'function') return () => {};
  let disposed = false;
  let handle = null;

  TaskChatShare.addListener('shareReceived', (data) => {
    if (disposed) return;
    const normalized = normalizeSharePayload(data);
    if (normalized) onShare(normalized);
  })
    .then((listener) => {
      if (disposed) {
        listener.remove?.().catch?.(() => {});
      } else {
        handle = listener;
      }
    })
    .catch(() => {});

  return () => {
    disposed = true;
    handle?.remove?.().catch?.(() => {});
  };
}
