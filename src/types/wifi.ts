export type SecurityType = 'WPA3' | 'WPA2' | 'WPA' | 'WEP' | 'OPEN';

export type WifiCategory =
  | 'Rumah'
  | 'Kantor'
  | 'Kafe & Resto'
  | 'Hotel & Travel'
  | 'Umum'
  | 'Lainnya';

export type FrequencyBand = 'Dual-Band' | '2.4 GHz' | '5 GHz' | '6 GHz';

export interface WifiEntry {
  id: string;
  ssid: string;
  password: string;
  security: SecurityType;
  category: WifiCategory;
  frequency: FrequencyBand;
  location: string;
  notes: string;
  hidden: boolean;
  favorite: boolean;
  loginSuccessVerified: boolean;
  lastConnectedAt: string; // ISO string
  connectCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExportLogItem {
  id: string;
  format: 'encrypted' | 'json' | 'csv' | 'txt';
  count: number;
  createdAt: string;
}

export interface VaultPayload {
  entries: WifiEntry[];
  exportHistory: ExportLogItem[];
  updatedAt: string;
}

export interface EncryptedEnvelope {
  app: 'SandiWiFi';
  version: 1;
  alg: 'AES-GCM-256';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
  savedAt: string;
  entryCountHint: number;
}

export interface VaultPreferences {
  autoLockMinutes: 0 | 1 | 5 | 15; // 0 = manual
  autoClearClipboard: boolean;
}

export type AppTab = 'vault' | 'scan' | 'export' | 'apk' | 'security';

export const WIFI_CATEGORIES: WifiCategory[] = [
  'Rumah',
  'Kantor',
  'Kafe & Resto',
  'Hotel & Travel',
  'Umum',
  'Lainnya',
];

export const SECURITY_TYPES: { value: SecurityType; label: string }[] = [
  { value: 'WPA3', label: 'WPA3' },
  { value: 'WPA2', label: 'WPA2' },
  { value: 'WPA', label: 'WPA' },
  { value: 'WEP', label: 'WEP' },
  { value: 'OPEN', label: 'Terbuka (Tanpa Sandi)' },
];

export const FREQUENCY_BANDS: FrequencyBand[] = [
  'Dual-Band',
  '2.4 GHz',
  '5 GHz',
  '6 GHz',
];
