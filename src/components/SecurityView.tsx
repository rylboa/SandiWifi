import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import type { EncryptedEnvelope, VaultPreferences } from '../types/wifi';
import { evaluatePasswordStrength } from '../lib/crypto';
import { PWAInstallButton } from './PWAInstallButton';

interface SecurityViewProps {
  envelope: EncryptedEnvelope | null;
  preferences: VaultPreferences;
  onUpdatePreferences: (prefs: VaultPreferences) => void;
  onChangeMasterPassword: (currentPassword: string, nextPassword: string) => Promise<boolean>;
  onLockNow: () => void;
  onResetVault: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export function SecurityView({
  envelope,
  preferences,
  onUpdatePreferences,
  onChangeMasterPassword,
  onLockNow,
  onResetVault,
  onNotify,
}: SecurityViewProps) {
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmNewPass, setConfirmNewPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [passError, setPassError] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetText, setResetText] = useState('');

  const strength = evaluatePasswordStrength(newPass);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    if (!currentPass) {
      setPassError('Masukkan kata sandi utama saat ini.');
      return;
    }
    if (newPass.length < 6) {
      setPassError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPass !== confirmNewPass) {
      setPassError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setChangingPass(true);
    try {
      const ok = await onChangeMasterPassword(currentPass, newPass);
      if (!ok) {
        setPassError('Kata sandi utama saat ini tidak sesuai.');
        return;
      }
      setCurrentPass('');
      setNewPass('');
      setConfirmNewPass('');
      onNotify('Kata sandi utama diperbarui & seluruh data dienkripsi ulang.');
    } finally {
      setChangingPass(false);
    }
  };

  const ciphertextSnippet = envelope
    ? `${envelope.ciphertext.slice(0, 148)}${envelope.ciphertext.length > 148 ? '…' : ''}`
    : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Keamanan & Android
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Pantau enkripsi aktif, atur kunci otomatis, dan ubah kata sandi utama brankas Anda.
          </p>
        </div>

        <button
          type="button"
          onClick={onLockNow}
          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B24] text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Lock className="w-4 h-4" />
          <span>Kunci Sekarang</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Live encryption inspection */}
          <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Bukti Enkripsi Data Tersimpan
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {envelope ? `${envelope.alg} · ${envelope.kdf} (${envelope.iterations.toLocaleString('id-ID')} iterasi)` : 'Belum ada data'}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Berikut cuplikan data acak (ciphertext) yang sebenarnya tersimpan di memori perangkat Anda. Tidak ada satu pun nama Wi-Fi atau kata sandi yang tersimpan dalam bentuk teks biasa.
            </p>

            {envelope && (
              <div className="rounded-xl bg-[#0B1117] border border-slate-800 p-3.5 overflow-x-auto">
                <p className="font-mono text-[11px] leading-relaxed text-teal-300 break-all">
                  {ciphertextSnippet}
                </p>
                <p className="mt-2 pt-2 border-t border-slate-800 font-mono text-[10px] text-slate-400 break-all tabular-nums">
                  IV: {envelope.iv} · Salt: {envelope.salt.slice(0, 16)}… · Panjang: {envelope.ciphertext.length} karakter
                </p>
              </div>
            )}
          </section>

          {/* Preferences */}
          <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Preferensi Keamanan
            </h2>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-1">
              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Kunci brankas otomatis
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Otomatis menghapus kunci dari memori saat tidak ada aktivitas.
                </p>
              </div>
              <select
                value={preferences.autoLockMinutes}
                onChange={(e) =>
                  onUpdatePreferences({
                    ...preferences,
                    autoLockMinutes: Number(e.target.value) as 0 | 1 | 5 | 15,
                  })
                }
                aria-label="Waktu kunci otomatis"
                className="sm:w-36 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100"
              >
                <option value={1}>1 menit</option>
                <option value={5}>5 menit</option>
                <option value={15}>15 menit</option>
                <option value={0}>Manual</option>
              </select>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Hapus clipboard otomatis
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mengosongkan sandi yang disalin setelah 30 detik.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.autoClearClipboard}
                onClick={() =>
                  onUpdatePreferences({
                    ...preferences,
                    autoClearClipboard: !preferences.autoClearClipboard,
                  })
                }
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                  preferences.autoClearClipboard
                    ? 'bg-[#0F766E] dark:bg-teal-600'
                    : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.autoClearClipboard ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* Change master password */}
          <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center gap-2.5 mb-4">
              <KeyRound className="w-4.5 h-4.5 text-[#0F766E] dark:text-teal-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ubah Kata Sandi Utama
              </h2>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  placeholder="Kata sandi utama saat ini"
                  autoComplete="current-password"
                  className="w-full min-h-[44px] pl-3.5 pr-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Sembunyikan sandi' : 'Lihat sandi'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="Kata sandi baru (min. 6)"
                  autoComplete="new-password"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100"
                />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={confirmNewPass}
                  onChange={(e) => setConfirmNewPass(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  autoComplete="new-password"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              {newPass.length > 0 && (
                <div className="flex items-center gap-2">
                  <div className="flex-1 grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-1 rounded-full ${
                          step <= strength.score ? strength.colorClass : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{strength.label}</span>
                </div>
              )}

              {passError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {passError}
                </p>
              )}

              <button
                type="submit"
                disabled={changingPass}
                className="min-h-[44px] px-5 rounded-xl bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {changingPass ? 'Mengenkripsi ulang…' : 'Simpan Kata Sandi Baru'}
              </button>
            </form>
          </section>
        </div>

        {/* Right column: Android integration & danger zone */}
        <div className="lg:col-span-5 space-y-5">
          <PWAInstallButton variant="card" />

          <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-4.5 h-4.5 text-[#0F766E] dark:text-teal-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Tips Penggunaan di Android
              </h2>
            </div>
            <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <li>
                <strong>Menyimpan dari Wi-Fi Android:</strong> Buka Pengaturan Android → Wi-Fi → pilih jaringan yang sudah sukses terhubung → ketuk <strong>Bagikan</strong> untuk melihat kata sandi atau kode QR, lalu simpan ke SandiWiFi.
              </li>
              <li>
                <strong>Tersambung tanpa mengetik ulang:</strong> Ketuk tombol <strong>QR</strong> pada kartu Wi-Fi untuk memindai langsung dari HP Android lain.
              </li>
              <li>
                <strong>Privasi browser:</strong> Untuk alasan keamanan sistem Android, aplikasi web (PWA) tidak dapat membaca sandi Wi-Fi sistem secara diam-diam tanpa izin pengguna.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-rose-200 dark:border-rose-900/60 p-5 space-y-3">
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
              <Trash2 className="w-4 h-4" />
              <h2 className="text-sm font-semibold">Hapus Seluruh Brankas</h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Menghapus semua data Wi-Fi terenkripsi dan kata sandi utama dari perangkat ini. Pastikan Anda sudah mengekspor cadangan terlebih dahulu.
            </p>

            {!showResetConfirm ? (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="min-h-[42px] px-4 rounded-xl border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                Hapus Data Brankas
              </button>
            ) : (
              <div className="space-y-3 pt-1">
                <input
                  type="text"
                  value={resetText}
                  onChange={(e) => setResetText(e.target.value)}
                  placeholder='Ketik HAPUS untuk konfirmasi'
                  className="w-full min-h-[42px] px-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-slate-50 dark:bg-[#0B1117] text-sm"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowResetConfirm(false);
                      setResetText('');
                    }}
                    className="flex-1 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={resetText.trim().toUpperCase() !== 'HAPUS'}
                    onClick={onResetVault}
                    className="flex-1 min-h-[40px] rounded-lg bg-rose-600 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                  >
                    Hapus Permanen
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
