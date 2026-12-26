import type {
  EncryptedEnvelope,
  FrequencyBand,
  SecurityType,
  WifiCategory,
  WifiEntry,
} from '../types/wifi';
import { WIFI_CATEGORIES } from '../types/wifi';

function makeDateStamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportEncryptedBackup(envelope: EncryptedEnvelope): string {
  const filename = `sandiwifi-terenkripsi-${makeDateStamp()}.swvault.json`;
  triggerDownload(filename, JSON.stringify(envelope, null, 2), 'application/json');
  return filename;
}

export function exportPlainJson(entries: WifiEntry[]): string {
  const filename = `sandiwifi-terbuka-${makeDateStamp()}.json`;
  const data = {
    app: 'SandiWiFi',
    exportedAt: new Date().toISOString(),
    warning: 'File ini TIDAK terenkripsi. Simpan dengan aman dan segera hapus setelah tidak diperlukan.',
    total: entries.length,
    entries,
  };
  triggerDownload(filename, JSON.stringify(data, null, 2), 'application/json');
  return filename;
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export function exportCsv(entries: WifiEntry[]): string {
  const filename = `sandiwifi-cadangan-${makeDateStamp()}.csv`;
  const headers = [
    'SSID',
    'Password',
    'Keamanan',
    'Kategori',
    'Frekuensi',
    'Lokasi',
    'Terakhir Terhubung',
    'Jumlah Koneksi',
    'Favorit',
    'Tersembunyi',
    'Catatan',
  ];
  const rows = entries.map((e) =>
    [
      e.ssid,
      e.password,
      e.security,
      e.category,
      e.frequency,
      e.location,
      e.lastConnectedAt,
      String(e.connectCount),
      e.favorite ? 'Ya' : 'Tidak',
      e.hidden ? 'Ya' : 'Tidak',
      e.notes,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
  triggerDownload(filename, csvContent, 'text/csv;charset=utf-8');
  return filename;
}

export function exportReadableText(entries: WifiEntry[]): string {
  const filename = `sandiwifi-daftar-${makeDateStamp()}.txt`;
  const lines = [
    'DAFTAR SANDI WI-FI — SANDIWIFI',
    `Diekspor pada: ${new Date().toLocaleString('id-ID')}`,
    `Total jaringan: ${entries.length}`,
    'PERINGATAN: File ini berisi kata sandi terbuka (tidak terenkripsi).',
    '------------------------------------------------------------',
    '',
  ];

  entries.forEach((e, idx) => {
    lines.push(`${idx + 1}. ${e.ssid}`);
    lines.push(`   Sandi      : ${e.security === 'OPEN' ? '(Tanpa sandi)' : e.password}`);
    lines.push(`   Keamanan   : ${e.security} · ${e.frequency}`);
    lines.push(`   Kategori   : ${e.category}${e.location ? ` — ${e.location}` : ''}`);
    lines.push(`   Terhubung  : ${new Date(e.lastConnectedAt).toLocaleDateString('id-ID')} (${e.connectCount}x)`);
    if (e.notes) lines.push(`   Catatan    : ${e.notes}`);
    lines.push('');
  });

  triggerDownload(filename, lines.join('\n'), 'text/plain;charset=utf-8');
  return filename;
}

function normalizeSecurity(raw: string | undefined): SecurityType {
  const val = (raw || 'WPA2').toUpperCase();
  if (val === 'WPA3' || val === 'SAE') return 'WPA3';
  if (val === 'WPA') return 'WPA';
  if (val === 'WEP') return 'WEP';
  if (val === 'OPEN' || val === 'NOPASS' || val === 'TERBUKA') return 'OPEN';
  return 'WPA2';
}

function normalizeCategory(raw: string | undefined): WifiCategory {
  if (!raw) return 'Lainnya';
  const match = WIFI_CATEGORIES.find((c) => c.toLowerCase() === raw.trim().toLowerCase());
  return match || 'Lainnya';
}

function normalizeFrequency(raw: string | undefined): FrequencyBand {
  if (!raw) return 'Dual-Band';
  if (raw.includes('6')) return '6 GHz';
  if (raw.includes('5')) return '5 GHz';
  if (raw.includes('2.4')) return '2.4 GHz';
  return 'Dual-Band';
}

export function normalizeImportedEntry(raw: Partial<WifiEntry>): WifiEntry | null {
  const ssid = typeof raw.ssid === 'string' ? raw.ssid.trim() : '';
  if (!ssid) return null;
  const now = new Date().toISOString();
  const security = normalizeSecurity(raw.security);
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    ssid,
    password: security === 'OPEN' ? '' : String(raw.password ?? ''),
    security,
    category: normalizeCategory(raw.category),
    frequency: normalizeFrequency(raw.frequency),
    location: typeof raw.location === 'string' ? raw.location : '',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    hidden: Boolean(raw.hidden),
    favorite: Boolean(raw.favorite),
    loginSuccessVerified: raw.loginSuccessVerified !== false,
    lastConnectedAt:
      typeof raw.lastConnectedAt === 'string' && !Number.isNaN(Date.parse(raw.lastConnectedAt))
        ? raw.lastConnectedAt
        : now,
    connectCount: typeof raw.connectCount === 'number' && raw.connectCount > 0 ? raw.connectCount : 1,
    createdAt:
      typeof raw.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt))
        ? raw.createdAt
        : now,
    updatedAt: now,
  };
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        result.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
  }
  result.push(current);
  return result;
}

export function parseCsvImport(text: string): WifiEntry[] {
  const clean = text.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headerCols = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (names: string[]) => headerCols.findIndex((h) => names.some((n) => h.includes(n)));

  const ssidIdx = idx(['ssid', 'nama']);
  const passIdx = idx(['password', 'sandi']);
  const secIdx = idx(['keamanan', 'security', 'auth']);
  const catIdx = idx(['kategori', 'category']);
  const freqIdx = idx(['frekuensi', 'freq', 'band']);
  const locIdx = idx(['lokasi', 'location', 'alamat']);
  const lastIdx = idx(['terakhir', 'last']);
  const countIdx = idx(['jumlah', 'count']);
  const favIdx = idx(['favorit', 'fav']);
  const hidIdx = idx(['tersembunyi', 'hidden']);
  const noteIdx = idx(['catatan', 'note']);

  if (ssidIdx === -1) return [];

  const entries: WifiEntry[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const unescapeFormula = (v: string | undefined) =>
      v && v.startsWith("'") && /^[=+\-@\t\r]/.test(v.slice(1)) ? v.slice(1) : v || '';

    const normalized = normalizeImportedEntry({
      ssid: unescapeFormula(cols[ssidIdx]),
      password: passIdx >= 0 ? unescapeFormula(cols[passIdx]) : '',
      security: secIdx >= 0 ? (cols[secIdx] as SecurityType) : 'WPA2',
      category: catIdx >= 0 ? (cols[catIdx] as WifiCategory) : 'Lainnya',
      frequency: freqIdx >= 0 ? (cols[freqIdx] as FrequencyBand) : 'Dual-Band',
      location: locIdx >= 0 ? unescapeFormula(cols[locIdx]) : '',
      lastConnectedAt: lastIdx >= 0 ? cols[lastIdx] : undefined,
      connectCount: countIdx >= 0 ? Number(cols[countIdx]) || 1 : 1,
      favorite: favIdx >= 0 ? cols[favIdx]?.toLowerCase() === 'ya' || cols[favIdx]?.toLowerCase() === 'true' : false,
      hidden: hidIdx >= 0 ? cols[hidIdx]?.toLowerCase() === 'ya' || cols[hidIdx]?.toLowerCase() === 'true' : false,
      notes: noteIdx >= 0 ? unescapeFormula(cols[noteIdx]) : '',
    });
    if (normalized) entries.push(normalized);
  }
  return entries;
}

export function mergeWifiEntries(
  existing: WifiEntry[],
  incoming: WifiEntry[],
  mode: 'merge' | 'replace'
): { entries: WifiEntry[]; added: number; updated: number } {
  if (mode === 'replace') {
    return { entries: incoming, added: incoming.length, updated: 0 };
  }
  const byKey = new Map<string, WifiEntry>();
  existing.forEach((e) => byKey.set(e.ssid.toLowerCase(), e));
  let added = 0;
  let updated = 0;

  for (const item of incoming) {
    const key = item.ssid.toLowerCase();
    if (byKey.has(key)) {
      const prev = byKey.get(key)!;
      byKey.set(key, {
        ...prev,
        ...item,
        id: prev.id,
        connectCount: Math.max(prev.connectCount, item.connectCount),
        updatedAt: new Date().toISOString(),
      });
      updated++;
    } else {
      byKey.set(key, item);
      added++;
    }
  }

  return { entries: Array.from(byKey.values()), added, updated };
}
