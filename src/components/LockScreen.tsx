import { useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Moon, ShieldCheck, Sun, Upload } from 'lucide-react';
import type { EncryptedEnvelope } from '../types/wifi';
import { evaluatePasswordStrength, isValidEnvelope, isWebCryptoAvailable } from '../lib/crypto';
import { PWAInstallButton } from './PWAInstallButton';

interface LockScreenProps {
  hasExistingVault: boolean;
  entryCountHint: number;
  lastSavedAt: string | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSetupVault: (masterPassword: string) => Promise<void>;
  onUnlockVault: (masterPassword: string) => Promise<boolean>;
  onRestoreEnvelope: (envelope: EncryptedEnvelope, masterPassword: string) => Promise<void>;
}

export function LockScreen({
  hasExistingVault,
  entryCountHint,
  lastSavedAt,
  theme,
  onToggleTheme,
  onSetupVault,
  onUnlockVault,
  onRestoreEnvelope,
}: LockScreenProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Restore backup flow when setting up fresh vault
  const [pendingBackup, setPendingBackup] = useState<EncryptedEnvelope | null>(null);
  const [backupFileName, setBackupFileName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const webCryptoOk = isWebCryptoAvailable();
  const strength = evaluatePasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!webCryptoOk) {
      setError('Browser Anda tidak mendukung Web Crypto API untuk enkripsi AES-256-GCM.');
      return;
    }

    if (pendingBackup) {
      if (!password) {
        setError('Masukkan Kata Sandi Utama dari file cadangan tersebut.');
        return;
      }
      setBusy(true);
      try {
        await onRestoreEnvelope(pendingBackup, password);
      } catch {
        setError('Kata sandi salah atau file cadangan rusak. Silakan coba lagi.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (hasExistingVault) {
      if (!password) {
        setError('Masukkan Kata Sandi Utama untuk membuka brankas.');
        return;
      }
      setBusy(true);
      try {
        const ok = await onUnlockVault(password);
        if (!ok) {
          setError('Kata Sandi Utama salah. Data tetap terenkripsi dan aman.');
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    // Create new vault
    if (password.length < 6) {
      setError('Kata Sandi Utama minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setBusy(true);
    try {
      await onSetupVault(password);
    } catch {
      setError('Gagal membuat brankas terenkripsi. Pastikan penyimpanan browser aktif.');
    } finally {
      setBusy(false);
    }
  };

  const handleBackupFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!isValidEnvelope(parsed)) {
        setError('File ini bukan cadangan terenkripsi SandiWiFi (.swvault.json) yang valid.');
        return;
      }
      setPendingBackup(parsed);
      setBackupFileName(file.name);
      setPassword('');
      setConfirmPassword('');
    } catch {
      setError('Tidak dapat membaca file cadangan. Pastikan format JSON valid.');
    } finally {
      e.target.value = '';
    }
  };

  const formattedSavedDate = lastSavedAt
    ? new Date(lastSavedAt).toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F5F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[#0F766E] flex items-center justify-center text-white">
            <ShieldCheck className="w-4.5 h-4.5" />
          </div>
          <span className="text-base font-bold tracking-tight">SandiWiFi</span>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131B24] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 lg:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Editorial context column */}
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-medium text-[#0F766E] dark:text-teal-400">
              Brankas Lokal · AES-256-GCM · Offline Ready
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
              Simpan semua sandi Wi-Fi tanpa perlu menghafal lagi.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              Setiap jaringan Wi-Fi yang pernah berhasil terhubung dienkripsi langsung di perangkat Anda menggunakan kata sandi utama. Tidak ada data yang dikirim ke server mana pun.
            </p>

            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Enkripsi Kuat Lokal</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Kunci diturunkan lewat PBKDF2-SHA256 (210.000 iterasi) lalu dikunci dengan AES-256-GCM.
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Ekspor & Kode QR Android</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Cadangkan dalam file terenkripsi, CSV, atau bagikan lewat kode QR standar Android.
                </p>
              </div>
            </div>
          </div>

          {/* Auth / Unlock Card */}
          <div className="lg:col-span-6">
            <div className="w-full max-w-md lg:ml-auto rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-6 sm:p-7">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-100 dark:border-teal-900/60 flex items-center justify-center text-[#0F766E] dark:text-teal-400 shrink-0">
                  {hasExistingVault || pendingBackup ? (
                    <Lock className="w-5 h-5" />
                  ) : (
                    <KeyRound className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {pendingBackup
                      ? 'Pulihkan File Cadangan'
                      : hasExistingVault
                        ? 'Buka Brankas SandiWiFi'
                        : 'Buat Kata Sandi Utama'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {pendingBackup
                      ? `${backupFileName} · ${pendingBackup.entryCountHint} jaringan`
                      : hasExistingVault
                        ? `${entryCountHint} jaringan tersimpan${formattedSavedDate ? ` · ${formattedSavedDate}` : ''}`
                        : 'Kunci ini melindungi seluruh sandi Wi-Fi Anda'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="master-password"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {pendingBackup ? 'Kata Sandi File Cadangan' : 'Kata Sandi Utama'}
                  </label>
                  <div className="relative">
                    <input
                      id="master-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError('');
                      }}
                      autoComplete={hasExistingVault || pendingBackup ? 'current-password' : 'new-password'}
                      placeholder={
                        hasExistingVault || pendingBackup
                          ? 'Masukkan kata sandi utama'
                          : 'Minimal 6 karakter'
                      }
                      className="w-full min-h-[46px] pl-3.5 pr-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E] dark:focus:ring-teal-500 focus:border-transparent"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {!hasExistingVault && !pendingBackup && password.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1.5 rounded-full transition-colors ${
                              step <= strength.score
                                ? strength.colorClass
                                : 'bg-slate-200 dark:bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Kekuatan: <span className="font-medium text-slate-700 dark:text-slate-300">{strength.label}</span>
                      </p>
                    </div>
                  )}
                </div>

                {!hasExistingVault && !pendingBackup && (
                  <div>
                    <label
                      htmlFor="confirm-password"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Konfirmasi Kata Sandi Utama
                    </label>
                    <input
                      id="confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (error) setError('');
                      }}
                      autoComplete="new-password"
                      placeholder="Ulangi kata sandi utama"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E] dark:focus:ring-teal-500 focus:border-transparent"
                    />
                  </div>
                )}

                {error && (
                  <p
                    role="alert"
                    className="text-xs font-medium text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-3 py-2.5"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {busy
                    ? 'Memproses enkripsi…'
                    : pendingBackup
                      ? 'Dekripsi & Pulihkan Brankas'
                      : hasExistingVault
                        ? 'Buka Brankas'
                        : 'Buat Brankas Terenkripsi'}
                </button>
              </form>

              {!hasExistingVault && (
                <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.swvault.json,application/json"
                    className="hidden"
                    onChange={handleBackupFileChange}
                  />
                  {pendingBackup ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingBackup(null);
                        setBackupFileName('');
                        setPassword('');
                        setError('');
                      }}
                      className="w-full min-h-[40px] text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Batal dan buat brankas baru saja
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Pulihkan dari Cadangan Terenkripsi</span>
                    </button>
                  )}
                </div>
              )}

              {!hasExistingVault && !pendingBackup && (
                <p className="mt-4 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Catatan: Karena enkripsi dilakukan penuh di perangkat tanpa server pemulihan, simpan Kata Sandi Utama Anda dengan baik.
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
