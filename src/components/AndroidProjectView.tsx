import { useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FolderArchive,
  Smartphone,
} from 'lucide-react';
import { ANDROID_PROJECT_FILES } from '../lib/androidProjectFiles';

interface AndroidProjectViewProps {
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const IMPROVEMENTS = [
  'Password hanya disimpan setelah koneksi sukses di callback onAvailable(), bukan sebelum terhubung.',
  'Ditambahkan gradle.properties (android.useAndroidX=true) agar build Gradle di GitHub Actions tidak gagal.',
  'Menggunakan ContextCompat.registerReceiver(..., RECEIVER_EXPORTED) untuk mencegah crash di Android 14+.',
  'Mendukung WPA3, WPA2, jaringan terbuka (OPEN), cek layanan Lokasi/GPS, dan penyamaran sandi.',
  'Dilengkapi tombol Ekspor JSON & CSV yang langsung kompatibel diimpor ke aplikasi web SandiWiFi.',
];

export function AndroidProjectView({ onNotify }: AndroidProjectViewProps) {
  const [selectedPath, setSelectedPath] = useState(
    'app/src/main/java/com/bro/wifisaver/MainActivity.kt'
  );
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);

  const selectedFile =
    ANDROID_PROJECT_FILES.find((f) => f.path === selectedPath) ?? ANDROID_PROJECT_FILES[0];

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopiedPath(selectedFile.path);
      onNotify(`Isi file ${selectedFile.label} disalin.`);
      window.setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      onNotify('Gagal menyalin isi file.', 'error');
    }
  };

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      const zip = new JSZip();
      const rootFolder = zip.folder('wifi-sandi-saver');
      if (!rootFolder) throw new Error('Gagal membuat folder ZIP.');

      for (const file of ANDROID_PROJECT_FILES) {
        rootFolder.file(file.path, file.content);
      }

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wifi-sandi-saver-android.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify('File wifi-sandi-saver-android.zip berhasil diunduh.');
    } catch {
      onNotify('Gagal membuat file ZIP proyek.', 'error');
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Proyek Android APK
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Source code native Kotlin + GitHub Actions yang sudah diperbaiki untuk scan Wi-Fi asli & dialog koneksi resmi Android.
          </p>
        </div>

        <button
          type="button"
          disabled={zipping}
          onClick={handleDownloadZip}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderArchive className="w-4 h-4" />
          <span>{zipping ? 'Membuat ZIP…' : 'Unduh ZIP Proyek'}</span>
        </button>
      </div>

      {/* Key improvements summary & quick GitHub steps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center gap-2.5 mb-3">
            <Smartphone className="w-4.5 h-4.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Peningkatan & Perbaikan Penting
            </h2>
          </div>
          <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {IMPROVEMENTS.map((item, idx) => (
              <li key={idx} className="flex gap-2.5">
                <span className="font-mono font-semibold text-[#0F766E] dark:text-teal-400 tabular-nums">
                  {idx + 1}.
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Build APK via GitHub Actions
            </h2>
            <ol className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-[#0F766E] dark:text-teal-400 tabular-nums">1.</span>
                <span>Klik <strong>Unduh ZIP Proyek</strong> lalu ekstrak folder <span className="font-mono">wifi-sandi-saver</span>.</span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-[#0F766E] dark:text-teal-400 tabular-nums">2.</span>
                <span>Buat repository baru di GitHub dan upload/push seluruh isinya (termasuk folder <span className="font-mono">.github</span>).</span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-[#0F766E] dark:text-teal-400 tabular-nums">3.</span>
                <span>Buka tab <strong>Actions</strong>, tunggu build selesai, lalu unduh <strong>wifi-sandi-saver-apk</strong> di bagian <strong>Artifacts</strong>.</span>
              </li>
            </ol>
          </div>
          <p className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            Format JSON dan CSV dari aplikasi APK ini dapat langsung diimpor ke tab <strong>Ekspor</strong> di SandiWiFi.
          </p>
        </section>
      </div>

      {/* File explorer + code preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div
          className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-3 space-y-1"
          role="tablist"
          aria-label="Daftar file proyek Android"
        >
          {ANDROID_PROJECT_FILES.map((file) => {
            const active = file.path === selectedFile.path;
            return (
              <button
                key={file.path}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedPath(file.path)}
                className={`w-full min-h-[48px] px-3 py-2 rounded-xl flex items-start gap-2.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-400'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <FileCode2 className="w-4 h-4 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold truncate">{file.label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {file.path}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8 rounded-2xl bg-[#0B1117] border border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-semibold text-slate-100 truncate">
                {selectedFile.path}
              </p>
              <p className="text-[11px] text-slate-400 truncate">{selectedFile.description}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyFile}
              className="min-h-[38px] px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedPath === selectedFile.path ? (
                <Check className="w-3.5 h-3.5 text-teal-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedPath === selectedFile.path ? 'Tersalin' : 'Salin'}</span>
            </button>
          </div>

          <pre className="p-4 overflow-x-auto max-h-[540px] text-[12px] leading-relaxed font-mono text-slate-200">
            <code>{selectedFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
