import { useState } from 'react';
import { Eye, EyeOff, QrCode, RefreshCw, X } from 'lucide-react';
import type { FrequencyBand, SecurityType, WifiCategory, WifiEntry } from '../types/wifi';
import { FREQUENCY_BANDS, SECURITY_TYPES, WIFI_CATEGORIES } from '../types/wifi';
import { evaluatePasswordStrength, generateStrongPassword, parseWifiQrString } from '../lib/crypto';

interface WifiFormModalProps {
  initialEntry: Partial<WifiEntry> | null;
  onSave: (data: Omit<WifiEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<void>;
  onClose: () => void;
}

export function WifiFormModal({ initialEntry, onSave, onClose }: WifiFormModalProps) {
  const isEditing = Boolean(initialEntry?.id);
  const [ssid, setSsid] = useState(initialEntry?.ssid ?? '');
  const [password, setPassword] = useState(initialEntry?.password ?? '');
  const [security, setSecurity] = useState<SecurityType>(initialEntry?.security ?? 'WPA2');
  const [category, setCategory] = useState<WifiCategory>(initialEntry?.category ?? 'Rumah');
  const [frequency, setFrequency] = useState<FrequencyBand>(initialEntry?.frequency ?? 'Dual-Band');
  const [location, setLocation] = useState(initialEntry?.location ?? '');
  const [notes, setNotes] = useState(initialEntry?.notes ?? '');
  const [hidden, setHidden] = useState(initialEntry?.hidden ?? false);
  const [favorite, setFavorite] = useState(initialEntry?.favorite ?? false);
  const [loginSuccessVerified, setLoginSuccessVerified] = useState(
    initialEntry?.loginSuccessVerified ?? true
  );
  const [showPassword, setShowPassword] = useState(false);

  const [showQrHelper, setShowQrHelper] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [qrFeedback, setQrFeedback] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const strength = evaluatePasswordStrength(password);

  const handleParseQr = () => {
    setQrFeedback('');
    const parsed = parseWifiQrString(qrInput);
    if (!parsed) {
      setQrFeedback('Format tidak dikenali. Contoh valid: WIFI:T:WPA;S:NamaWiFi;P:Sandi;;');
      return;
    }
    setSsid(parsed.ssid);
    setPassword(parsed.password);
    setSecurity(parsed.security);
    setHidden(parsed.hidden);
    setShowQrHelper(false);
    setQrInput('');
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanSsid = ssid.trim();
    if (!cleanSsid) {
      setError('Nama jaringan Wi-Fi (SSID) wajib diisi.');
      return;
    }
    if (security !== 'OPEN' && !password) {
      setError('Masukkan kata sandi Wi-Fi atau ubah keamanan ke Terbuka.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: initialEntry?.id,
        ssid: cleanSsid,
        password: security === 'OPEN' ? '' : password,
        security,
        category,
        frequency,
        location: location.trim(),
        notes: notes.trim(),
        hidden,
        favorite,
        loginSuccessVerified,
        lastConnectedAt: initialEntry?.lastConnectedAt ?? new Date().toISOString(),
        connectCount: initialEntry?.connectCount ?? 1,
      });
      onClose();
    } catch {
      setError('Gagal menyimpan dan mengenkripsi data Wi-Fi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wifi-form-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-3 pb-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-4">
            <h2
              id="wifi-form-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {isEditing ? 'Edit Jaringan Wi-Fi' : 'Simpan Sandi Wi-Fi Baru'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup formulir"
              className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {/* Quick Android QR text import helper */}
          <div>
            <button
              type="button"
              onClick={() => setShowQrHelper((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-medium text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>{showQrHelper ? 'Tutup impor teks QR' : 'Isi cepat dari teks QR Wi-Fi Android'}</span>
            </button>

            {showQrHelper && (
              <div className="mt-2.5 p-3 rounded-xl bg-slate-50 dark:bg-[#0B1117] border border-slate-200 dark:border-slate-800 space-y-2">
                <input
                  type="text"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="WIFI:T:WPA;S:NamaWiFi;P:SandiWiFi;;"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B24] font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
                {qrFeedback && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{qrFeedback}</p>
                )}
                <button
                  type="button"
                  onClick={handleParseQr}
                  className="min-h-[38px] px-3.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium cursor-pointer"
                >
                  Terapkan ke Formulir
                </button>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="wifi-ssid"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Nama Wi-Fi (SSID)
            </label>
            <input
              id="wifi-ssid"
              type="text"
              value={ssid}
              onChange={(e) => {
                setSsid(e.target.value);
                if (error) setError('');
              }}
              placeholder="Contoh: Indihome-Rumah-5G"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="wifi-security"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Protokol Keamanan
              </label>
              <select
                id="wifi-security"
                value={security}
                onChange={(e) => setSecurity(e.target.value as SecurityType)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              >
                {SECURITY_TYPES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="wifi-category"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Kategori Tempat
              </label>
              <select
                id="wifi-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as WifiCategory)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              >
                {WIFI_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {security !== 'OPEN' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="wifi-password"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Kata Sandi Wi-Fi
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPassword(generateStrongPassword(16));
                    setShowPassword(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Buat sandi acak</span>
                </button>
              </div>
              <div className="relative">
                <input
                  id="wifi-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Masukkan kata sandi Wi-Fi"
                  className="w-full min-h-[44px] pl-3.5 pr-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] font-mono text-sm text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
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
              {password.length > 0 && (
                <div className="mt-2 flex items-center gap-2">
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
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {strength.label}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="wifi-frequency"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Frekuensi
              </label>
              <select
                id="wifi-frequency"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as FrequencyBand)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              >
                {FREQUENCY_BANDS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="wifi-location"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Lokasi (Opsional)
              </label>
              <input
                id="wifi-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Contoh: Lantai 2, Jl. Sudirman"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="wifi-notes"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Catatan (Opsional)
            </label>
            <textarea
              id="wifi-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Minta reset router ke admin bila lambat"
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E] resize-none"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-3 min-h-[40px] cursor-pointer">
              <input
                type="checkbox"
                checked={loginSuccessVerified}
                onChange={(e) => setLoginSuccessVerified(e.target.checked)}
                className="w-4 h-4 rounded accent-[#0F766E]"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300">
                Terverifikasi dari login Wi-Fi yang sukses
              </span>
            </label>

            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <label className="flex items-center gap-2.5 min-h-[36px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={favorite}
                  onChange={(e) => setFavorite(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#0F766E]"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300">Tandai favorit</span>
              </label>

              <label className="flex items-center gap-2.5 min-h-[36px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hidden}
                  onChange={(e) => setHidden(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#0F766E]"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300">Jaringan tersembunyi (hidden)</span>
              </label>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-3 py-2.5"
            >
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center gap-2.5 sticky bottom-0 bg-white dark:bg-[#131B24] pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[46px] rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {saving ? 'Mengenkripsi…' : isEditing ? 'Simpan Perubahan' : 'Simpan ke Brankas'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
