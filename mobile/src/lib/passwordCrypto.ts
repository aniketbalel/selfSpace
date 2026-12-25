import * as Crypto from 'expo-crypto';
import { utf8Encode } from './helpers';

// Pure-JS SHA-256 + HMAC-SHA256 + PBKDF2-HMAC-SHA256 compatible with Web TaskChat's app_auth hashes.
// Supports both `pbkdf2_sha256$<iter>$<saltHex>$<hashHex>` and legacy `sha256_iter$<iter>$<saltHex>$<hashHex>`.

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  if (!hex || hex.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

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

function sha256Bytes(inputBytes: Uint8Array): Uint8Array {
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
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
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

function hmacSha256(keyBytes: Uint8Array, msgBytes: Uint8Array): Uint8Array {
  const blockSize = 64;
  const k = keyBytes.length > blockSize ? sha256Bytes(keyBytes) : keyBytes;
  const oPad = new Uint8Array(blockSize + 32);
  const iPad = new Uint8Array(blockSize + msgBytes.length);
  for (let i = 0; i < blockSize; i++) {
    const kb = i < k.length ? k[i] : 0;
    oPad[i] = kb ^ 0x5c;
    iPad[i] = kb ^ 0x36;
  }
  iPad.set(msgBytes, blockSize);
  oPad.set(sha256Bytes(iPad), blockSize);
  return sha256Bytes(oPad);
}

function pbkdf2Sha256Js(password: string, saltBytes: Uint8Array, iterations: number): string {
  const pwBytes = utf8Encode(String(password));
  const saltBlock = new Uint8Array(saltBytes.length + 4);
  saltBlock.set(saltBytes, 0);
  saltBlock[saltBytes.length + 3] = 1; // INT(1) big-endian

  let u = hmacSha256(pwBytes, saltBlock);
  const t = new Uint8Array(u);
  for (let i = 1; i < iterations; i++) {
    u = hmacSha256(pwBytes, u);
    for (let j = 0; j < 32; j++) t[j] ^= u[j];
  }
  return `pbkdf2_sha256$${iterations}$${bytesToHex(saltBytes)}$${bytesToHex(t)}`;
}

function deriveFallbackHash(password: string, saltBytes: Uint8Array, iterations = 5000): string {
  const pwBytes = utf8Encode(String(password));
  let cur: Uint8Array = new Uint8Array(saltBytes.length + pwBytes.length);
  cur.set(saltBytes, 0);
  cur.set(pwBytes, saltBytes.length);
  for (let i = 0; i < iterations; i++) cur = sha256Bytes(cur);
  return `sha256_iter$${iterations}$${bytesToHex(saltBytes)}$${bytesToHex(cur)}`;
}

function randomSaltBytes(length = 16): Uint8Array {
  return Crypto.getRandomBytes(length);
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 30));
}

export async function hashPassword(password: string): Promise<string> {
  const str = String(password || '');
  if (str.length < 6) {
    throw new Error('Password must be at least 6 characters');
  }
  const salt = randomSaltBytes(16);
  // Yield so loading/disabled button states render before synchronous PBKDF2 runs
  await yieldToUi();
  // Keep 120000 iterations for full cross-compatibility with TaskChat Web
  return pbkdf2Sha256Js(str, salt, 120000);
}

export async function verifyPassword(password: string, storedHash?: string | null): Promise<boolean> {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4) return false;
  const [algo, iterStr, saltHex] = parts;
  const iterations = Number(iterStr);
  const salt = hexToBytes(saltHex);
  if (!Number.isFinite(iterations) || iterations < 100 || salt.length < 8) return false;

  // Yield so the Unlock button spinner & disabled state paint before heavy hashing
  await yieldToUi();

  if (algo === 'pbkdf2_sha256') {
    const computed = pbkdf2Sha256Js(String(password || ''), salt, iterations);
    return constantTimeEqual(computed, storedHash);
  }
  if (algo === 'sha256_iter') {
    const computed = deriveFallbackHash(String(password || ''), salt, iterations);
    return constantTimeEqual(computed, storedHash);
  }
  return false;
}

export async function computeSessionFingerprint(storedHash?: string | null): Promise<string> {
  if (!storedHash) return '';
  return bytesToHex(sha256Bytes(utf8Encode(String(storedHash)))).slice(0, 24);
}
