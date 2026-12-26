import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  if (variant === 'card') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-between gap-3 p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800/70 text-left hover:bg-teal-50 dark:hover:bg-teal-950/55 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#0F766E] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                Pasang di Layar Utama Android
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {isInstallable
                  ? 'Ketuk untuk instal sebagai aplikasi offline'
                  : 'Lihat cara memasang aplikasi SandiWiFi'}
              </p>
            </div>
          </div>
          <Download className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
        </button>

        {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Pasang App</span>
      </button>

      {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
    </>
  );
}

function InstallGuideModal({ isIOS, onClose }: { isIOS: boolean; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-6 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3
              id="install-guide-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {isIOS ? 'Pasang di iPhone / iPad' : 'Pasang di Android'}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Jalankan SandiWiFi langsung seperti aplikasi penuh, tanpa browser bar dan bisa dipakai offline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="min-w-[40px] min-h-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
          {isIOS ? (
            <>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-[#0F766E] dark:text-teal-400 mt-0.5 tabular-nums">1.</span>
                <span>Ketuk tombol <strong>Bagikan</strong> (ikon kotak dengan panah ke atas) di bilah Safari.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-[#0F766E] dark:text-teal-400 mt-0.5 tabular-nums">2.</span>
                <span>Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong>.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-[#0F766E] dark:text-teal-400 mt-0.5 tabular-nums">3.</span>
                <span>Ketuk <strong>Tambah</strong> untuk menampilkan ikon SandiWiFi.</span>
              </li>
            </>
          ) : (
            <>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-[#0F766E] dark:text-teal-400 mt-0.5 tabular-nums">1.</span>
                <span>Buka halaman ini di <strong>Google Chrome</strong> atau browser Android lainnya.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-[#0F766E] dark:text-teal-400 mt-0.5 tabular-nums">2.</span>
                <span>Ketuk menu titik tiga (⋮) di pojok kanan atas browser.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-[#0F766E] dark:text-teal-400 mt-0.5 tabular-nums">3.</span>
                <span>Pilih <strong>Instal aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.</span>
              </li>
            </>
          )}
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-sm font-medium hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors cursor-pointer"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 right-4 sm:right-auto z-40 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-medium shadow-md"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Mode Offline — Brankas terenkripsi tetap dapat diakses penuh.</span>
    </div>
  );
}
