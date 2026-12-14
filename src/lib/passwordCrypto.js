// Salted PBKDF2-SHA256 password hashing (with pure-JS SHA-256 fallback for insecure HTTP LAN contexts)

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  if (!hex || hex.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function randomSaltBytes(length = 16) {
  const bytes = new Uint8Array(length);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

// Pure-JS SHA-256 for non-HTTPS LAN contexts where crypto.subtle is unavailable
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Bytes(inputBytes) {
  const len = inputBytes.length;
  const bitLen = len * 8;
  const padLen = ((len + 9 + 63) >> 6) << 6;
  const padded = new Uint8Array(padLen);
  padded.set(inputBytes);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => outView.setUint32(idx * 4, val, false));
  return out;
}

export function deriveFallbackHash(password, saltBytes, iterations = 5000) {
  const pwBytes = new TextEncoder().encode(String(password));
  let cur = new Uint8Array(saltBytes.length + pwBytes.length);
  cur.set(saltBytes, 0);
  cur.set(pwBytes, saltBytes.length);
  for (let i = 0; i < iterations; i++) {
    cur = sha256Bytes(cur);
  }
  return `sha256_iter$${iterations}$${bytesToHex(saltBytes)}$${bytesToHex(cur)}`;
}

async function derivePbkdf2Hash(password, saltBytes, iterations = 120000) {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(String(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return `pbkdf2_sha256$${iterations}$${bytesToHex(saltBytes)}$${bytesToHex(new Uint8Array(bits))}`;
}

export async function hashPassword(password) {
  const str = String(password || '');
  if (str.length < 4) {
    throw new Error('Password must be at least 4 characters');
  }
  const salt = randomSaltBytes(16);
  if (globalThis.crypto && globalThis.crypto.subtle) {
    return derivePbkdf2Hash(str, salt, 120000);
  }
  return deriveFallbackHash(str, salt, 5000);
}

export async function verifyPassword(password, storedHash) {
  if (!password || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4) return false;
  const [scheme, iterStr, saltHex] = parts;
  const iterations = Number(iterStr);
  const saltBytes = hexToBytes(saltHex);
  if (!Number.isFinite(iterations) || iterations <= 0 || saltBytes.length === 0) return false;

  if (scheme === 'pbkdf2_sha256') {
    if (!globalThis.crypto || !globalThis.crypto.subtle) return false;
    const candidate = await derivePbkdf2Hash(String(password), saltBytes, iterations);
    return constantTimeEqual(candidate, storedHash);
  }
  if (scheme === 'sha256_iter') {
    const candidate = deriveFallbackHash(String(password), saltBytes, iterations);
    return constantTimeEqual(candidate, storedHash);
  }
  return false;
}

export function generateHexSalt(length = 16) {
  return bytesToHex(randomSaltBytes(length));
}

export async function computeSessionFingerprint(passwordHash) {
  if (!passwordHash) return '';
  const bytes = new TextEncoder().encode(String(passwordHash));
  if (globalThis.crypto && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return bytesToHex(new Uint8Array(digest)).slice(0, 24);
  }
  return bytesToHex(sha256Bytes(bytes)).slice(0, 24);
}

function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64) {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function isWebCryptoEncryptionAvailable() {
  return Boolean(globalThis.crypto && globalThis.crypto.subtle);
}

export async function deriveEncryptionKey(password, encSaltHex) {
  if (!isWebCryptoEncryptionAvailable()) return null;
  const enc = new TextEncoder();
  const saltBytes = hexToBytes(encSaltHex);
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(String(password)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 120000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptJsonValue(key, obj) {
  if (!key) return obj;
  const iv = randomSaltBytes(12);
  const plainBytes = new TextEncoder().encode(JSON.stringify(obj));
  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainBytes
  );
  return {
    id: obj.id,
    __enc: true,
    iv: bytesToHex(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptJsonValue(key, record) {
  if (!record || !record.__enc) return record;
  if (!key) throw new Error('Workspace is locked');
  const iv = hexToBytes(record.iv);
  const ct = base64ToBytes(record.ct);
  const plainBuf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ct
  );
  const decoded = JSON.parse(new TextDecoder().decode(plainBuf));
  return { ...decoded, id: record.id };
}

export async function encryptBlobRecord(key, rec) {
  if (!key || !rec?.blob) return rec;
  const iv = randomSaltBytes(12);
  const plainBuf = await rec.blob.arrayBuffer();
  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainBuf
  );
  return {
    id: rec.id,
    __enc: true,
    iv: bytesToHex(iv),
    mime: rec.mime || rec.blob.type || 'application/octet-stream',
    ct: cipherBuf,
  };
}

export async function decryptBlobRecord(key, rec) {
  if (!rec || !rec.__enc) return rec;
  if (!key) throw new Error('Workspace is locked');
  const iv = hexToBytes(rec.iv);
  const plainBuf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    rec.ct
  );
  const mime = rec.mime || 'application/octet-stream';
  return {
    id: rec.id,
    mime,
    blob: new Blob([plainBuf], { type: mime }),
  };
}
