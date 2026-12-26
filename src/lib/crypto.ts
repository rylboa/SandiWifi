import type { EncryptedEnvelope, SecurityType, VaultPayload } from '../types/wifi';

const PBKDF2_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isWebCryptoAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.crypto !== 'undefined' &&
    typeof window.crypto.subtle !== 'undefined'
  );
}

export async function deriveAesKey(
  masterPassword: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(masterPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function createEncryptedEnvelope(
  payload: VaultPayload,
  masterPassword: string
): Promise<{ envelope: EncryptedEnvelope; key: CryptoKey; salt: Uint8Array<ArrayBuffer> }> {
  const saltBuffer = new ArrayBuffer(SALT_BYTES);
  const salt = new Uint8Array(saltBuffer);
  crypto.getRandomValues(salt);

  const key = await deriveAesKey(masterPassword, salt, PBKDF2_ITERATIONS);
  const envelope = await encryptWithKey(payload, key, salt, PBKDF2_ITERATIONS);
  return { envelope, key, salt };
}

export async function encryptWithKey(
  payload: VaultPayload,
  key: CryptoKey,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number = PBKDF2_ITERATIONS
): Promise<EncryptedEnvelope> {
  const ivBuffer = new ArrayBuffer(IV_BYTES);
  const iv = new Uint8Array(ivBuffer);
  crypto.getRandomValues(iv);

  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  return {
    app: 'SandiWiFi',
    version: 1,
    alg: 'AES-GCM-256',
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuffer)),
    savedAt: new Date().toISOString(),
    entryCountHint: payload.entries.length,
  };
}

export async function decryptEnvelope(
  envelope: EncryptedEnvelope,
  masterPassword: string
): Promise<{ payload: VaultPayload; key: CryptoKey; salt: Uint8Array<ArrayBuffer> }> {
  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const ciphertext = fromBase64(envelope.ciphertext);
  const iterations = envelope.iterations || PBKDF2_ITERATIONS;

  const key = await deriveAesKey(masterPassword, salt, iterations);

  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );

  const decoded = new TextDecoder().decode(plainBuffer);
  const parsed = JSON.parse(decoded) as VaultPayload;

  if (!Array.isArray(parsed.entries)) {
    throw new Error('Format isi brankas tidak valid.');
  }

  return {
    payload: {
      entries: parsed.entries,
      exportHistory: Array.isArray(parsed.exportHistory) ? parsed.exportHistory : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    },
    key,
    salt,
  };
}

export function isValidEnvelope(value: unknown): value is EncryptedEnvelope {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    obj.app === 'SandiWiFi' &&
    obj.version === 1 &&
    obj.alg === 'AES-GCM-256' &&
    typeof obj.salt === 'string' &&
    typeof obj.iv === 'string' &&
    typeof obj.ciphertext === 'string' &&
    typeof obj.iterations === 'number'
  );
}

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  colorClass: string;
} {
  if (!password) {
    return { score: 0, label: 'Belum diisi', colorClass: 'bg-slate-300 dark:bg-slate-700' };
  }
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;

  const clamped = Math.min(4, Math.max(1, score)) as 1 | 2 | 3 | 4;
  const map: Record<1 | 2 | 3 | 4, { label: string; colorClass: string }> = {
    1: { label: 'Lemah', colorClass: 'bg-rose-500' },
    2: { label: 'Cukup', colorClass: 'bg-amber-500' },
    3: { label: 'Kuat', colorClass: 'bg-teal-500' },
    4: { label: 'Sangat Kuat', colorClass: 'bg-emerald-600' },
  };
  return { score: clamped, ...map[clamped] };
}

export function generateStrongPassword(length = 16): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*-_';
  const buf = new Uint32Array(length);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += charset[buf[i] % charset.length];
  }
  return out;
}

function escapeWifiQrField(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

function unescapeWifiQrField(value: string): string {
  return value.replace(/\\([\\;,:"])/g, '$1');
}

export function buildWifiQrString(
  ssid: string,
  password: string,
  security: SecurityType,
  hidden: boolean
): string {
  const authType = security === 'OPEN' ? 'nopass' : security === 'WEP' ? 'WEP' : 'WPA';
  const safeSsid = escapeWifiQrField(ssid);
  const safePass = authType === 'nopass' ? '' : escapeWifiQrField(password);
  const hiddenFlag = hidden ? 'true' : 'false';
  return `WIFI:T:${authType};S:${safeSsid};P:${safePass};H:${hiddenFlag};;`;
}

export function parseWifiQrString(raw: string): {
  ssid: string;
  password: string;
  security: SecurityType;
  hidden: boolean;
} | null {
  const trimmed = raw.trim();
  if (!trimmed.toUpperCase().startsWith('WIFI:')) return null;

  const body = trimmed.slice(5);
  const fields: Record<string, string> = {};
  let key = '';
  let val = '';
  let readingKey = true;
  let escaped = false;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (escaped) {
      if (readingKey) key += ch;
      else val += '\\' + ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (readingKey && ch === ':') {
      readingKey = false;
      continue;
    }
    if (!readingKey && ch === ';') {
      if (key) {
        fields[key.toUpperCase()] = unescapeWifiQrField(val);
      }
      key = '';
      val = '';
      readingKey = true;
      continue;
    }
    if (readingKey) key += ch;
    else val += ch;
  }

  if (!fields.S) return null;

  const t = (fields.T || 'WPA').toUpperCase();
  let security: SecurityType = 'WPA2';
  if (t === 'NOPASS' || t === 'OPEN' || t === '') security = 'OPEN';
  else if (t === 'WEP') security = 'WEP';
  else if (t === 'WPA3' || t === 'SAE') security = 'WPA3';
  else if (t === 'WPA' || t === 'WPA2') security = 'WPA2';

  return {
    ssid: fields.S,
    password: fields.P || '',
    security,
    hidden: (fields.H || '').toLowerCase() === 'true',
  };
}
