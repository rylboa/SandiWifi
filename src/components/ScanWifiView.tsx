import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Info,
  Pencil,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { SecurityType, WifiCategory, WifiEntry } from '../types/wifi';
import { WIFI_CATEGORIES } from '../types/wifi';
import { parseWifiQrString } from '../lib/crypto';
import { decodeQrFromImageFile } from '../lib/qrDecoder';
import { useOnlineStatus } from '../hooks/usePWAInstall';

interface NetworkConnectionLike {
  type?: string;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface DecodedWifi {
  ssid: string;
  password: string;
  security: SecurityType;
  hidden: boolean;
  source: 'camera' | 'image' | 'text';
}

interface ScanWifiViewProps {
  existingEntries: WifiEntry[];
  onQuickSave: (data: Omit<WifiEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<void>;
  onOpenManualForm: (prefill?: Partial<WifiEntry>) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

function getNetworkConnection(): NetworkConnectionLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NetworkConnectionLike;
    mozConnection?: NetworkConnectionLike;
    webkitConnection?: NetworkConnectionLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

function formatConnectionType(conn: NetworkConnectionLike | null, isOnline: boolean): string {
  if (!isOnline) return 'Tidak terhubung (Offline)';
  if (!conn?.type) {
    return conn?.effectiveType ? `Online (${conn.effectiveType.toUpperCase()})` : 'Terhubung (tipe disembunyikan browser)';
  }
  const map: Record<string, string> = {
    wifi: 'Wi-Fi',
    ethernet: 'Ethernet / LAN',
    cellular: 'Seluler (Data)',
    bluetooth: 'Bluetooth',
    wimax: 'WiMAX',
    other: 'Lainnya',
    none: 'Tidak terhubung',
    unknown: 'Terhubung (tidak diketahui)',
  };
  return map[conn.type] || conn.type;
}

export function ScanWifiView({
  existingEntries,
  onQuickSave,
  onOpenManualForm,
  onNotify,
}: ScanWifiViewProps) {
  const isOnline = useOnlineStatus();
  const [connTick, setConnTick] = useState(0);

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  // Image / text decode state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [decodingImage, setDecodingImage] = useState(false);
  const [decodeError, setDecodeError] = useState('');
  const [qrTextInput, setQrTextInput] = useState('');

  // Decoded preview & quick save options
  const [decoded, setDecoded] = useState<DecodedWifi | null>(null);
  const [revealDecodedPass, setRevealDecodedPass] = useState(false);
  const [category, setCategory] = useState<WifiCategory>('Rumah');
  const [location, setLocation] = useState('');
  const [saving, setSaving] = useState(false);

  // Listen to real browser Network Information API updates
  useEffect(() => {
    const conn = getNetworkConnection();
    if (!conn?.addEventListener) return;
    const handleChange = () => setConnTick((v) => v + 1);
    conn.addEventListener('change', handleChange);
    return () => {
      conn.removeEventListener?.('change', handleChange);
    };
  }, []);

  const networkInfo = useMemo(() => {
    void connTick;
    const conn = getNetworkConnection();
    return {
      conn,
      typeLabel: formatConnectionType(conn, isOnline),
      downlink: typeof conn?.downlink === 'number' && conn.downlink > 0 ? `${conn.downlink} Mbps` : null,
      rtt: typeof conn?.rtt === 'number' && conn.rtt > 0 ? `${conn.rtt} ms` : null,
      isWifiHint: conn?.type === 'wifi',
    };
  }, [connTick, isOnline]);

  const matchingExisting = useMemo(() => {
    if (!decoded) return null;
    return existingEntries.find(
      (item) => item.ssid.toLowerCase() === decoded.ssid.toLowerCase()
    ) ?? null;
  }, [decoded, existingEntries]);

  const stopCamera = useCallback(() => {
    activeRef.current = false;
    setCameraActive(false);
    setTorchOn(false);
    setTorchSupported(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleDecodedRaw = useCallback(
    (raw: string, source: DecodedWifi['source']) => {
      const parsed = parseWifiQrString(raw);
      if (!parsed) {
        setDecodeError(
          'Kode QR terbaca, tetapi bukan format Wi-Fi Android (harus diawali WIFI:T:...;S:...;P:...;;).'
        );
        return false;
      }
      setDecodeError('');
      setCameraError('');
      setRevealDecodedPass(false);
      const existing = existingEntries.find(
        (item) => item.ssid.toLowerCase() === parsed.ssid.toLowerCase()
      );
      if (existing) {
        setCategory(existing.category);
        setLocation(existing.location);
      }
      setDecoded({ ...parsed, source });
      onNotify(`Jaringan "${parsed.ssid}" berhasil dipindai.`);
      return true;
    },
    [existingEntries, onNotify]
  );

  const scanFrame = useCallback(() => {
    if (!activeRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video && canvas && video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (width > 0 && height > 0) {
        const scale = Math.min(1, 720 / Math.max(width, height));
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const result = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (result?.data) {
            const ok = handleDecodedRaw(result.data, 'camera');
            if (ok) {
              stopCamera();
              return;
            }
          }
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanFrame);
  }, [handleDecodedRaw, stopCamera]);

  const startCamera = async () => {
    setCameraError('');
    setDecodeError('');
    setDecoded(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Browser ini tidak mendukung akses kamera langsung. Gunakan tombol Unggah Screenshot QR sebagai alternatif.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      activeRef.current = true;
      setCameraActive(true);

      const track = stream.getVideoTracks()[0];
      const capabilities = track?.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
      setTorchSupported(Boolean(capabilities?.torch));

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      stopCamera();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraError(
          'Izin kamera ditolak. Aktifkan izin kamera di pengaturan browser, atau unggah screenshot kode QR Wi-Fi.'
        );
      } else if (name === 'NotFoundError') {
        setCameraError(
          'Kamera tidak ditemukan pada perangkat ini. Gunakan unggah screenshot QR atau tempel teks QR.'
        );
      } else {
        setCameraError(
          'Tidak dapat membuka kamera saat ini. Pastikan tidak dipakai aplikasi lain atau gunakan unggah gambar QR.'
        );
      }
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopCamera();
    setDecodeError('');
    setCameraError('');
    setDecodingImage(true);
    try {
      const raw = await decodeQrFromImageFile(file);
      if (!raw) {
        setDecodeError(
          'Tidak ditemukan kode QR pada gambar ini. Pastikan screenshot menampilkan kode QR Wi-Fi secara utuh dan jelas.'
        );
        return;
      }
      handleDecodedRaw(raw, 'image');
    } catch {
      setDecodeError('Gagal memproses gambar. Coba pilih file PNG atau JPG lain.');
    } finally {
      setDecodingImage(false);
    }
  };

  const handleParseText = (e: React.FormEvent) => {
    e.preventDefault();
    setDecodeError('');
    if (!qrTextInput.trim()) return;
    const ok = handleDecodedRaw(qrTextInput, 'text');
    if (ok) setQrTextInput('');
  };

  const handleSaveDecoded = async () => {
    if (!decoded) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await onQuickSave({
        id: matchingExisting?.id,
        ssid: decoded.ssid,
        password: decoded.security === 'OPEN' ? '' : decoded.password,
        security: decoded.security,
        category,
        frequency: matchingExisting?.frequency ?? 'Dual-Band',
        location: location.trim(),
        notes: matchingExisting?.notes ?? '',
        hidden: decoded.hidden,
        favorite: matchingExisting?.favorite ?? false,
        loginSuccessVerified: true,
        lastConnectedAt: now,
        connectCount: matchingExisting ? matchingExisting.connectCount + 1 : 1,
      });
      setDecoded(null);
      setLocation('');
      setRevealDecodedPass(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Pindai & Simpan Wi-Fi
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Pindai kode QR Wi-Fi dari kamera atau screenshot untuk langsung menyimpan jaringan yang terkoneksi ke brankas terenkripsi.
        </p>
      </div>

      {/* Live Browser Network Status Card */}
      <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                isOnline
                  ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-400'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400'
              }`}
            >
              {isOnline ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Status Koneksi Perangkat Saat Ini
              </p>
              <p className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {networkInfo.typeLabel}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {networkInfo.downlink ? `Kecepatan est. ${networkInfo.downlink}` : 'Kecepatan tidak dilaporkan browser'}
                {networkInfo.rtt ? ` · Latensi ${networkInfo.rtt}` : ''}
                {networkInfo.conn?.saveData ? ' · Hemat data aktif' : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenManualForm({
                loginSuccessVerified: true,
                lastConnectedAt: new Date().toISOString(),
              })
            }
            className="min-h-[42px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Simpan Manual</span>
          </button>
        </div>

        <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex gap-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <p>
            Untuk keamanan privasi, browser web di Android tidak diizinkan memindai daftar SSID sekitar atau membaca password Wi-Fi sistem secara diam-diam. Gunakan <strong>Pindai QR</strong> atau <strong>Unggah Screenshot QR</strong> dari menu <em>Pengaturan → Wi-Fi → Bagikan</em> untuk menangkap sandi asli dengan aman.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Real QR Scanner & Screenshot Decoder */}
        <section className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Pemindai Kode QR Wi-Fi Langsung
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mendukung kamera belakang Android maupun unggah screenshot galeri.
                </p>
              </div>
              {cameraActive && torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {torchOn ? 'Matikan Senter' : 'Nyalakan Senter'}
                </button>
              )}
            </div>

            {/* Video viewfinder */}
            <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#0B1117] border border-slate-200 dark:border-slate-800 flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              />
              <canvas ref={canvasRef} className="hidden" />

              {cameraActive ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-2xl border-2 border-teal-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]" />
                </div>
              ) : (
                <div className="text-center px-6 py-8">
                  <QrCode className="w-12 h-12 text-slate-500 mx-auto" />
                  <p className="mt-3 text-sm font-medium text-slate-200">
                    Siap memindai kode QR Wi-Fi
                  </p>
                  <p className="mt-1 text-xs text-slate-400 max-w-xs mx-auto">
                    Nyalakan kamera untuk memindai QR dari HP teman/router, atau pilih screenshot dari galeri jika memakai 1 HP.
                  </p>
                </div>
              )}
            </div>

            {/* Scanner actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>Hentikan Kamera</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  className="min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Buka Kamera QR</span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageUpload}
              />
              <button
                type="button"
                disabled={decodingImage}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                <span>{decodingImage ? 'Membaca QR…' : 'Unggah Screenshot QR'}</span>
              </button>
            </div>

            {cameraError && (
              <p
                role="alert"
                className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 rounded-lg px-3 py-2.5"
              >
                {cameraError}
              </p>
            )}

            {decodeError && (
              <p
                role="alert"
                className="text-xs font-medium text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-3 py-2.5"
              >
                {decodeError}
              </p>
            )}

            {/* Quick text QR paste */}
            <form
              onSubmit={handleParseText}
              className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
            >
              <label
                htmlFor="qr-text-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Atau tempel teks QR Wi-Fi
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="qr-text-input"
                  type="text"
                  value={qrTextInput}
                  onChange={(e) => setQrTextInput(e.target.value)}
                  placeholder="WIFI:T:WPA;S:NamaWiFi;P:Sandi;;"
                  className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  Baca Teks
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Right: Decoded preview & step-by-step Android guide */}
        <section className="lg:col-span-5 space-y-5">
          {decoded && (
            <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-teal-300 dark:border-teal-700 p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-[#0F766E] dark:text-teal-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#0F766E] dark:text-teal-400">
                      {matchingExisting ? 'Jaringan sudah ada (akan diperbarui)' : 'Berhasil terbaca'}
                    </p>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {decoded.ssid}
                    </h3>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#F3F5F8] dark:bg-[#0B1117] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {decoded.security === 'OPEN' ? 'Keamanan: Terbuka' : `Sandi (${decoded.security})`}
                    {decoded.hidden ? ' · Tersembunyi' : ''}
                  </p>
                  <p className="font-mono text-sm text-slate-900 dark:text-slate-100 truncate">
                    {decoded.security === 'OPEN'
                      ? 'Tanpa kata sandi'
                      : revealDecodedPass
                        ? decoded.password
                        : '••••••••••••'}
                  </p>
                </div>
                {decoded.security !== 'OPEN' && (
                  <button
                    type="button"
                    onClick={() => setRevealDecodedPass((v) => !v)}
                    aria-label={revealDecodedPass ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {revealDecodedPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="decoded-category"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Kategori
                  </label>
                  <select
                    id="decoded-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as WifiCategory)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-xs text-slate-900 dark:text-slate-100"
                  >
                    {WIFI_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="decoded-location"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Lokasi (Opsional)
                  </label>
                  <input
                    id="decoded-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Contoh: Rumah utama"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenManualForm({
                      id: matchingExisting?.id,
                      ssid: decoded.ssid,
                      password: decoded.password,
                      security: decoded.security,
                      hidden: decoded.hidden,
                      category: matchingExisting?.category ?? category,
                      location: location.trim() || matchingExisting?.location || '',
                      loginSuccessVerified: true,
                    })
                  }
                  className="min-h-[44px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Lengkap</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveDecoded}
                  className="flex-1 min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {saving
                      ? 'Mengenkripsi…'
                      : matchingExisting
                        ? 'Perbarui di Brankas'
                        : 'Simpan ke Brankas'}
                  </span>
                </button>
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-4.5 h-4.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Cara Simpan Wi-Fi yang Sedang Terkoneksi
              </h2>
            </div>

            <ol className="space-y-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-[#0F766E] dark:text-teal-400 tabular-nums">1.</span>
                <span>
                  Buka <strong>Pengaturan → Koneksi / Wi-Fi</strong> di HP Android Anda, lalu ketuk jaringan Wi-Fi yang sedang aktif terhubung.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-[#0F766E] dark:text-teal-400 tabular-nums">2.</span>
                <span>
                  Ketuk ikon <strong>Bagikan (Kode QR)</strong>, lalu verifikasi sidik jari atau PIN layar HP Anda.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-[#0F766E] dark:text-teal-400 tabular-nums">3.</span>
                <span>
                  Ambil <strong>Screenshot</strong> halaman QR tersebut, lalu kembali ke sini dan pilih <strong>Unggah Screenshot QR</strong> — atau pindai langsung jika memakai 2 perangkat.
                </span>
              </li>
            </ol>

            <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Hapus screenshot QR dari galeri setelah tersimpan di brankas agar kata sandi Anda tetap terlindungi enkripsi AES-256-GCM.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
