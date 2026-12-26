import { useRef, useState } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Lock,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type { EncryptedEnvelope, ExportLogItem, WifiEntry } from '../types/wifi';
import { decryptEnvelope, isValidEnvelope } from '../lib/crypto';
import {
  exportCsv,
  exportEncryptedBackup,
  exportPlainJson,
  exportReadableText,
  normalizeImportedEntry,
  parseCsvImport,
} from '../lib/exportUtils';
import { PasswordConfirmModal } from './PasswordConfirmModal';

interface ExportImportViewProps {
  entries: WifiEntry[];
  exportHistory: ExportLogItem[];
  currentEnvelope: EncryptedEnvelope | null;
  onVerifyPassword: (masterPassword: string) => Promise<boolean>;
  onRecordExport: (format: ExportLogItem['format'], count: number) => Promise<void>;
  onImportEntries: (incoming: WifiEntry[], mode: 'merge' | 'replace') => Promise<{ added: number; updated: number }>;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

type PendingPlainExport = 'json' | 'csv' | 'txt' | null;

export function ExportImportView({
  entries,
  exportHistory,
  currentEnvelope,
  onVerifyPassword,
  onRecordExport,
  onImportEntries,
  onNotify,
}: ExportImportViewProps) {
  const [pendingPlainExport, setPendingPlainExport] = useState<PendingPlainExport>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  // Encrypted import password prompt
  const [pendingEncryptedFile, setPendingEncryptedFile] = useState<{
    envelope: EncryptedEnvelope;
    name: string;
  } | null>(null);
  const [backupPass, setBackupPass] = useState('');
  const [backupErr, setBackupErr] = useState('');
  const [importing, setImporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleEncryptedExport = async () => {
    if (!currentEnvelope) {
      onNotify('Brankas belum siap untuk diekspor.', 'error');
      return;
    }
    const filename = exportEncryptedBackup(currentEnvelope);
    await onRecordExport('encrypted', entries.length);
    onNotify(`Cadangan terenkripsi diunduh (${filename}).`);
  };

  const handleConfirmedPlainExport = async (password: string): Promise<boolean> => {
    const ok = await onVerifyPassword(password);
    if (!ok) return false;
    if (!pendingPlainExport) return true;

    let filename = '';
    if (pendingPlainExport === 'json') filename = exportPlainJson(entries);
    if (pendingPlainExport === 'csv') filename = exportCsv(entries);
    if (pendingPlainExport === 'txt') filename = exportReadableText(entries);

    await onRecordExport(pendingPlainExport, entries.length);
    onNotify(`File ${filename} berhasil diunduh.`);
    return true;
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();

      if (lower.endsWith('.csv')) {
        const parsed = parseCsvImport(text);
        if (parsed.length === 0) {
          onNotify('Tidak ada data Wi-Fi valid yang ditemukan dalam file CSV.', 'error');
          return;
        }
        const res = await onImportEntries(parsed, importMode);
        onNotify(`Impor selesai: ${res.added} ditambah, ${res.updated} diperbarui.`);
        return;
      }

      const json = JSON.parse(text) as unknown;

      // Case 1: Encrypted SandiWiFi envelope
      if (isValidEnvelope(json)) {
        setPendingEncryptedFile({ envelope: json, name: file.name });
        setBackupPass('');
        setBackupErr('');
        return;
      }

      // Case 2: Plain SandiWiFi JSON or raw array
      const arr = Array.isArray(json)
        ? json
        : json && typeof json === 'object' && Array.isArray((json as { entries?: unknown[] }).entries)
          ? (json as { entries: unknown[] }).entries
          : null;

      if (!arr) {
        onNotify('Format file JSON tidak dikenali.', 'error');
        return;
      }

      const normalized = arr
        .map((item) => normalizeImportedEntry(item as Partial<WifiEntry>))
        .filter((x): x is WifiEntry => x !== null);

      if (normalized.length === 0) {
        onNotify('File tidak berisi entri Wi-Fi yang valid.', 'error');
        return;
      }

      const res = await onImportEntries(normalized, importMode);
      onNotify(`Impor JSON selesai: ${res.added} ditambah, ${res.updated} diperbarui.`);
    } catch {
      onNotify('Gagal membaca file impor. Pastikan format file sesuai.', 'error');
    }
  };

  const handleDecryptAndImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedFile) return;
    if (!backupPass) {
      setBackupErr('Masukkan kata sandi dari file cadangan tersebut.');
      return;
    }

    setImporting(true);
    setBackupErr('');
    try {
      const { payload } = await decryptEnvelope(pendingEncryptedFile.envelope, backupPass);
      const res = await onImportEntries(payload.entries, importMode);
      setPendingEncryptedFile(null);
      setBackupPass('');
      onNotify(`Cadangan terenkripsi dipulihkan: ${res.added} ditambah, ${res.updated} diperbarui.`);
    } catch {
      setBackupErr('Kata sandi salah atau file cadangan rusak.');
    } finally {
      setImporting(false);
    }
  };

  const formatLabels: Record<ExportLogItem['format'], string> = {
    encrypted: 'Cadangan Terenkripsi (.swvault)',
    json: 'JSON Terbuka',
    csv: 'CSV Spreadsheet',
    txt: 'Daftar Teks (.txt)',
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Ekspor & Impor Data
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Cadangkan seluruh sandi Wi-Fi Anda dengan aman atau pindahkan ke perangkat Android baru.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Export options */}
        <section className="lg:col-span-7 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Pilih Format Ekspor ({entries.length} jaringan)
          </h2>

          {/* Recommended encrypted export */}
          <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-teal-300 dark:border-teal-800 p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-[#0F766E] dark:text-teal-400">
                    Direkomendasikan · AES-256-GCM
                  </p>
                  <h3 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                    Cadangan Terenkripsi (.swvault.json)
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Seluruh sandi tetap teracak saat disimpan di Google Drive, kartu SD, atau WhatsApp pribadi. Hanya bisa dibuka dengan Kata Sandi Utama Anda.
                  </p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleEncryptedExport}
              className="mt-4 w-full sm:w-auto min-h-[44px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Unduh Cadangan Terenkripsi</span>
            </button>
          </div>

          {/* Unencrypted exports with confirmation gate */}
          <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
            <div className="px-5 py-3.5 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/25 rounded-t-2xl">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Format di bawah berisi kata sandi terbuka dan memerlukan konfirmasi Kata Sandi Utama.</span>
            </div>

            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="w-5 h-5 text-slate-500 dark:text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">CSV Spreadsheet</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Buka di Google Sheets atau Microsoft Excel.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={entries.length === 0}
                onClick={() => setPendingPlainExport('csv')}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap cursor-pointer"
              >
                Ekspor CSV
              </button>
            </div>

            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <FileJson className="w-5 h-5 text-slate-500 dark:text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">JSON Terbuka</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Format terstruktur untuk dipindahkan ke alat lain.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={entries.length === 0}
                onClick={() => setPendingPlainExport('json')}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap cursor-pointer"
              >
                Ekspor JSON
              </button>
            </div>

            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <FileText className="w-5 h-5 text-slate-500 dark:text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Daftar Teks (.txt)</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Mudah dibaca dan dicetak untuk cadangan fisik.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={entries.length === 0}
                onClick={() => setPendingPlainExport('txt')}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap cursor-pointer"
              >
                Ekspor TXT
              </button>
            </div>
          </div>
        </section>

        {/* Import & history column */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Impor File Cadangan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Mendukung file terenkripsi <span className="font-mono">.swvault.json</span>, JSON terbuka, maupun CSV hasil ekspor SandiWiFi.
            </p>

            {/* Mode selector */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1117]">
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  importMode === 'merge'
                    ? 'bg-white dark:bg-[#1A2430] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Gabungkan
              </button>
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  importMode === 'replace'
                    ? 'bg-white dark:bg-[#1A2430] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Ganti Semua
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,.swvault.json,application/json,text/csv"
              className="hidden"
              onChange={handleFileSelected}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0F766E] dark:hover:border-teal-500 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Pilih File untuk Diimpor</span>
            </button>

            {pendingEncryptedFile && (
              <form
                onSubmit={handleDecryptAndImport}
                className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 space-y-3"
              >
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                  Dekripsi: {pendingEncryptedFile.name}
                </p>
                <input
                  type="password"
                  value={backupPass}
                  onChange={(e) => {
                    setBackupPass(e.target.value);
                    if (backupErr) setBackupErr('');
                  }}
                  placeholder="Kata sandi file cadangan"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100"
                />
                {backupErr && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{backupErr}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingEncryptedFile(null)}
                    className="flex-1 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={importing}
                    className="flex-1 min-h-[40px] rounded-lg bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                  >
                    {importing ? 'Memproses…' : 'Dekripsi & Impor'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Riwayat Ekspor Terakhir
            </h2>
            {exportHistory.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Belum ada riwayat ekspor. Disarankan membuat cadangan terenkripsi secara berkala.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {exportHistory.slice(0, 6).map((item) => (
                  <li key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
                      {formatLabels[item.format]}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                      {item.count} Wi-Fi ·{' '}
                      {new Date(item.createdAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {pendingPlainExport && (
        <PasswordConfirmModal
          title={`Konfirmasi Ekspor ${pendingPlainExport.toUpperCase()}`}
          description="Masukkan Kata Sandi Utama Anda untuk membuka dan mengunduh daftar sandi Wi-Fi."
          warningText="File ini tidak terenkripsi. Siapa pun yang membuka file ini dapat membaca seluruh sandi Wi-Fi Anda."
          confirmLabel="Unduh File"
          onConfirm={handleConfirmedPlainExport}
          onClose={() => setPendingPlainExport(null)}
        />
      )}
    </div>
  );
}
