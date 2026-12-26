import type { EncryptedEnvelope, VaultPreferences } from '../types/wifi';
import { isValidEnvelope } from './crypto';

const VAULT_STORAGE_KEY = 'sandiwifi_encrypted_vault_v1';
const PREFS_STORAGE_KEY = 'sandiwifi_preferences_v1';
const THEME_STORAGE_KEY = 'sandiwifi_theme';

export const DEFAULT_PREFERENCES: VaultPreferences = {
  autoLockMinutes: 5,
  autoClearClipboard: true,
};

export function loadEncryptedEnvelope(): EncryptedEnvelope | null {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isValidEnvelope(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveEncryptedEnvelope(envelope: EncryptedEnvelope): void {
  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(envelope));
}

export function clearEncryptedEnvelope(): void {
  localStorage.removeItem(VAULT_STORAGE_KEY);
}

export function loadRawVaultString(): string | null {
  try {
    return localStorage.getItem(VAULT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function loadPreferences(): VaultPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<VaultPreferences>;
    const validMinutes = [0, 1, 5, 15].includes(parsed.autoLockMinutes ?? -1)
      ? (parsed.autoLockMinutes as 0 | 1 | 5 | 15)
      : DEFAULT_PREFERENCES.autoLockMinutes;
    return {
      autoLockMinutes: validMinutes,
      autoClearClipboard:
        typeof parsed.autoClearClipboard === 'boolean'
          ? parsed.autoClearClipboard
          : DEFAULT_PREFERENCES.autoClearClipboard,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: VaultPreferences): void {
  localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}
