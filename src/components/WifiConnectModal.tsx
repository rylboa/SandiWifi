import { useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Share2,
  Wifi,
  X,
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import type { WifiEntry } from '../types/wifi';
import { buildWifiQrString } from '../lib/crypto';

interface WifiConnectModalProps {
  entry: WifiEntry;
  autoCopied: boolean;
  autoClearClipboard: boolean;
  onCopyPassword: (entry: WifiEntry) => void;
  onMarkConnected: (id: string) => Promise<void>;
  onClose: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

export function WifiConnectModal({
  entry,
  autoCopied,
  autoClearClipboard,
  onCopyPassword,
  onMarkConnected,
  onClose,
  onNotify,
}: WifiConnectModalProps) {
  const [revealPassword, setRevealPassword] = useState(false);
  const [copiedSsid, setCopiedSsid] = useState(false);
  const [marking, setMarking] = useState(false);
  const qrWrapRef = useRef<HTMLDivElement>(null);

  const isOpen = entry.security === 'OPEN';
  const android = isAndroidDevice();
  const qrString = buildWifiQrString(entry.ssid, entry.password, entry.security, entry.hidden);
  const canWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopySsid = async () => {
    try {
      await navigator.clipboard.writeText(entry.ssid);
      setCopiedSsid(true);
      onNotify(`Nama jaringan "${entry.ssid}" disalin.`);
      window.setTimeout(() => setCopiedSsid(false), 1800);
    } catch {
      onNotify('Gagal menyalin nama jaringan.', 'error');
    }
  };

  const buildQrCardBlob = async (): Promise<Blob | null> => {
    const canvas = qrWrapRef.current?.querySelector('canvas');
    if (!canvas) return null;

    const pad = 28;
    const footerH = 52;
    const out = document.createElement('canvas');
    out.width = canvas.width + pad * 2;
    out.height = canvas.height + pad * 2 + footerH;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, pad, pad);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(entry.ssid, out.width / 2, canvas.height + pad + 24);
    ctx.fillStyle = '#526071';
    ctx.font = '12px sans-serif';
    ctx.fillText(
      `Keamanan: ${isOpen ? 'Terbuka' : entry.security} · Pindai untuk terhubung`,
      out.width / 2,
      canvas.height + pad + 44
    );

    return new Promise((resolve) => out.toBlob((blob) => resolve(blob), 'image/png'));
  };

  const handleDownloadQr = async () => {
    const blob = await buildQrCardBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hubungkan-${entry.ssid.replace(/[^a-zA-Z0-9-_]+/g, '-').toLowerCase()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify('Kartu QR Wi-Fi berhasil diunduh.');
  };

  const handleShareQr = async () => {
    if (!canWebShare) return;
    try {
      const blob = await buildQrCardBlob();
      const fileName = `wifi-${entry.ssid.replace(/[^a-zA-Z0-9-_]+/g, '-').toLowerCase()}.png`;
      if (blob) {
        const file = new File([blob], fileName, { type: 'image/png' });
        const navWithShare = navigator as Navigator & {
          canShare?: (data: ShareData) => boolean;
        };
        if (navWithShare.canShare?.({ files: [file] })) {
          await navigator.share({
            title: `Wi-Fi: ${entry.ssid}`,
            text: `Pindai QR ini untuk terhubung ke jaringan Wi-Fi "${entry.ssid}".`,
            files: [file],
          });
          return;
        }
      }
      await navigator.share({
        title: `Wi-Fi: ${entry.ssid}`,
        text: isOpen
          ? `Wi-Fi: ${entry.ssid} (Tanpa sandi)`
          : `Wi-Fi: ${entry.ssid}\nSandi: ${entry.password}`,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onNotify('Tidak dapat membuka menu bagikan di perangkat ini.', 'error');
    }
  };

  const handleConfirmConnected = async () => {
    setMarking(true);
    try {
      await onMarkConnected(entry.id);
      onClose();
    } finally {
      setMarking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-3 pb-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-400 flex items-center justify-center shrink-0">
                <Wifi className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="connect-modal-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
                >
                  Hubungkan ke {entry.ssid}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isOpen ? 'Jaringan Terbuka' : entry.security} · {entry.frequency} · {entry.category}
                  {entry.hidden ? ' · Tersembunyi' : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog hubungkan"
              className="min-w-[40px] min-h-[40px] -mr-2 -mt-1 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-4">
          {/* Auto-copy status & quick copy rows */}
          {!isOpen && (
            <div className="rounded-xl bg-teal-50/80 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800/70 px-3.5 py-3 flex items-start gap-2.5 text-xs text-teal-900 dark:text-teal-200">
              <CheckCircle2 className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {autoCopied
                  ? `Kata sandi "${entry.ssid}" sudah otomatis disalin${autoClearClipboard ? ' (dihapus otomatis dalam 30 detik)' : ''}. Tinggal buka pengaturan Wi-Fi lalu tempel.`
                  : 'Ketuk ikon salin di bawah untuk menyalin kata sandi sebelum membuka pengaturan Wi-Fi.'}
              </p>
            </div>
          )}

          <div className="space-y-2">
            {/* SSID row */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F3F5F8] dark:bg-[#0B1117]">
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Nama Jaringan (SSID)</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {entry.ssid}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopySsid}
                aria-label="Salin nama Wi-Fi"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
              >
                {copiedSsid ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            {/* Password row */}
            {!isOpen && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F3F5F8] dark:bg-[#0B1117]">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Kata Sandi</p>
                  <p className="font-mono text-sm text-slate-900 dark:text-slate-100 truncate">
                    {revealPassword ? entry.password : '••••••••••••'}
                  </p>
                </div>
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setRevealPassword((v) => !v)}
                    aria-label={revealPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {revealPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopyPassword(entry)}
                    aria-label="Salin kata sandi"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#0F766E] dark:text-teal-400 hover:bg-teal-100/60 dark:hover:bg-teal-950/60 cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Primary Android Wi-Fi Settings launcher */}
          {android && (
            <a
              href="intent:#Intent;action=android.settings.WIFI_SETTINGS;end"
              className="w-full min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Buka Pengaturan Wi-Fi Android</span>
            </a>
          )}

          {/* Scannable QR preview */}
          <div className="pt-2 flex flex-col items-center">
            <div ref={qrWrapRef} className="p-3 rounded-2xl bg-white border border-slate-200">
              <QRCodeCanvas
                value={qrString}
                size={168}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0F172A"
              />
            </div>
            <p className="mt-2.5 text-center text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
              Pindai dari HP/tablet lain untuk langsung terhubung otomatis tanpa mengetik sandi.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadQr}
                className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh QR</span>
              </button>
              {canWebShare && (
                <button
                  type="button"
                  onClick={handleShareQr}
                  className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Bagikan QR</span>
                </button>
              )}
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed text-center">
            Browser Android tidak mengizinkan aplikasi web mengganti koneksi Wi-Fi sistem secara diam-diam. Pilih jaringan <strong>{entry.ssid}</strong> di pengaturan Wi-Fi lalu tempel sandi yang sudah disalin.
          </p>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shrink-0 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={marking}
            onClick={handleConfirmConnected}
            className={`flex-1 min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-60 ${
              android
                ? 'bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600'
                : 'bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{marking ? 'Menyimpan…' : 'Tandai Sudah Terhubung'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
