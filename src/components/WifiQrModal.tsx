import { useRef, useState } from 'react';
import { Check, Copy, Download, Eye, EyeOff, X } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import type { WifiEntry } from '../types/wifi';
import { buildWifiQrString } from '../lib/crypto';

interface WifiQrModalProps {
  entry: WifiEntry;
  onClose: () => void;
  onCopyPassword: (entry: WifiEntry) => void;
}

export function WifiQrModal({ entry, onClose, onCopyPassword }: WifiQrModalProps) {
  const [revealPassword, setRevealPassword] = useState(false);
  const [copiedQrText, setCopiedQrText] = useState(false);
  const qrContainerRef = useRef<HTMLDivElement>(null);

  const qrString = buildWifiQrString(entry.ssid, entry.password, entry.security, entry.hidden);

  const handleDownloadQr = () => {
    const canvas = qrContainerRef.current?.querySelector('canvas');
    if (!canvas) return;

    // Draw on a clean white card with SSID label for easier printing/sharing
    const pad = 32;
    const footerH = 56;
    const out = document.createElement('canvas');
    out.width = canvas.width + pad * 2;
    out.height = canvas.height + pad * 2 + footerH;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, pad, pad);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(entry.ssid, out.width / 2, canvas.height + pad + 26);
    ctx.fillStyle = '#526071';
    ctx.font = '12px sans-serif';
    ctx.fillText(
      `Keamanan: ${entry.security} · Pindai dari kamera / Wi-Fi Android`,
      out.width / 2,
      canvas.height + pad + 46
    );

    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `qr-wifi-${entry.ssid.replace(/[^a-zA-Z0-9-_]+/g, '-').toLowerCase()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyQrString = async () => {
    try {
      await navigator.clipboard.writeText(qrString);
      setCopiedQrText(true);
      setTimeout(() => setCopiedQrText(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-6 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3
              id="qr-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
            >
              {entry.ssid}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {entry.security === 'OPEN' ? 'Jaringan Terbuka' : entry.security} · {entry.frequency} · {entry.category}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kode QR"
            className="min-w-[40px] min-h-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center">
          <div
            ref={qrContainerRef}
            className="p-4 rounded-2xl bg-white border border-slate-200"
          >
            <QRCodeCanvas
              value={qrString}
              size={208}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#0F172A"
            />
          </div>
          <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
            Arahkan kamera HP Android atau menu <strong>Pengaturan → Wi-Fi → Pindai QR</strong> untuk tersambung otomatis.
          </p>
        </div>

        {entry.security !== 'OPEN' && (
          <div className="mt-4 flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B1117] border border-slate-200 dark:border-slate-800">
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Kata Sandi</p>
              <p className="font-mono text-sm text-slate-900 dark:text-slate-100 truncate">
                {revealPassword ? entry.password : '••••••••••••'}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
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
                aria-label="Salin sandi"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopyQrString}
            className="min-h-[44px] flex items-center justify-center gap-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {copiedQrText ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copiedQrText ? 'Tersalin' : 'Salin Kode QR'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadQr}
            className="min-h-[44px] flex items-center justify-center gap-2 px-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Unduh PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
