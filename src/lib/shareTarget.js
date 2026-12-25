// Web build helper; native Android Share Target lives in the Expo app (mobile/).

export function formatSharedText(payload) {
  const subject = String(payload?.subject || '').trim();
  const text = String(payload?.text || '').trim();
  if (!subject && !text) return '';
  if (!subject) return text;
  if (!text) return subject;
  if (text.toLowerCase().includes(subject.toLowerCase())) return text;
  return `${subject}\n${text}`;
}

export async function hydrateSharedFiles() {
  return [];
}

export async function discardNativeSharedFiles() {}

export async function drainPendingNativeShare() {
  return null;
}

export function subscribeNativeShare() {
  return () => {};
}
