import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  QrCode,
  Search,
  Star,
  Trash2,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import type { WifiCategory, WifiEntry } from '../types/wifi';
import { WIFI_CATEGORIES } from '../types/wifi';

interface VaultViewProps {
  entries: WifiEntry[];
  onAddNew: () => void;
  onEdit: (entry: WifiEntry) => void;
  onDelete: (id: string) => Promise<void>;
  onToggleFavorite: (id: string) => Promise<void>;
  onMarkConnected: (id: string) => Promise<void>;
  onCopyPassword: (entry: WifiEntry) => void;
  onConnect: (entry: WifiEntry) => void;
  onShowQr: (entry: WifiEntry) => void;
  onGoToImport: () => void;
  onGoToScan: () => void;
}

type SortKey = 'recent' | 'frequent' | 'name';

export function VaultView({
  entries,
  onAddNew,
  onEdit,
  onDelete,
  onToggleFavorite,
  onMarkConnected,
  onCopyPassword,
  onConnect,
  onShowQr,
  onGoToImport,
  onGoToScan,
}: VaultViewProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | 'Favorit' | WifiCategory>('Semua');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const verifiedCount = useMemo(
    () => entries.filter((e) => e.loginSuccessVerified).length,
    [entries]
  );
  const favoriteCount = useMemo(() => entries.filter((e) => e.favorite).length, [entries]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (categoryFilter === 'Favorit' && !entry.favorite) return false;
      if (
        categoryFilter !== 'Semua' &&
        categoryFilter !== 'Favorit' &&
        entry.category !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        entry.ssid.toLowerCase().includes(q) ||
        entry.location.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.notes.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.ssid.localeCompare(b.ssid, 'id');
      if (sortBy === 'frequent') return b.connectCount - a.connectCount;
      return Date.parse(b.lastConnectedAt) - Date.parse(a.lastConnectedAt);
    });
  }, [entries, query, categoryFilter, sortBy]);

  return (
    <div className="space-y-6">
      {/* Top heading row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Brankas Wi-Fi
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {entries.length} tersimpan · {verifiedCount} login sukses · {favoriteCount} favorit
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onGoToScan}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B24] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span>Pindai QR</span>
          </button>
          <button
            type="button"
            onClick={onAddNew}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Wi-Fi</span>
          </button>
        </div>
      </div>

      {/* Empty state for brand-new vault */}
      {entries.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 px-6 py-12 sm:py-16 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-100 dark:border-teal-900/60 flex items-center justify-center text-[#0F766E] dark:text-teal-400">
            <Wifi className="w-7 h-7" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
            Belum ada jaringan Wi-Fi tersimpan
          </h2>
          <p className="mt-2 max-w-md mx-auto text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Catat jaringan Wi-Fi yang sudah berhasil terhubung, atau tempel teks QR dari menu Bagikan Wi-Fi Android. Semua sandi otomatis dienkripsi dengan AES-256-GCM.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={onAddNew}
              className="w-full sm:w-auto min-h-[46px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Wi-Fi Pertama</span>
            </button>
            <button
              type="button"
              onClick={onGoToImport}
              className="w-full sm:w-auto min-h-[46px] px-5 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Impor Cadangan</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Search and sort controls */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama Wi-Fi, lokasi, atau catatan…"
                aria-label="Cari jaringan Wi-Fi"
                className="w-full min-h-[46px] pl-10 pr-10 rounded-xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E] dark:focus:ring-teal-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Urutkan daftar Wi-Fi"
              className="sm:w-52 min-h-[46px] px-3.5 rounded-xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
            >
              <option value="recent">Terbaru terhubung</option>
              <option value="frequent">Paling sering dipakai</option>
              <option value="name">Nama jaringan (A–Z)</option>
            </select>
          </div>

          {/* Interactive filter tabs */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
            role="tablist"
            aria-label="Filter kategori Wi-Fi"
          >
            {(['Semua', 'Favorit', ...WIFI_CATEGORIES] as const).map((tab) => {
              const active = categoryFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(tab)}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-teal-600 text-white'
                      : 'bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          {/* Wi-Fi card grid */}
          {filteredEntries.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-10 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Tidak ada jaringan yang cocok dengan filter ini.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategoryFilter('Semua');
                }}
                className="mt-3 text-xs font-medium text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
              >
                Reset pencarian dan filter
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredEntries.map((entry) => {
                const isRevealed = Boolean(revealedIds[entry.id]);
                const isConfirmingDelete = confirmDeleteId === entry.id;
                const formattedDate = new Date(entry.lastConnectedAt).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                });

                return (
                  <article
                    key={entry.id}
                    className="flex flex-col rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 p-5"
                  >
                    {/* Header row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {entry.ssid}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                          {entry.category}
                          <span aria-hidden="true"> · </span>
                          {entry.security === 'OPEN' ? 'Terbuka' : entry.security}
                          <span aria-hidden="true"> · </span>
                          {entry.frequency}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(entry.id)}
                        aria-label={entry.favorite ? 'Hapus dari favorit' : 'Tandai favorit'}
                        className="min-w-[40px] min-h-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-amber-500 transition-colors cursor-pointer shrink-0"
                      >
                        <Star
                          className={`w-4.5 h-4.5 ${
                            entry.favorite ? 'fill-amber-400 text-amber-500' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {/* Password display row */}
                    <div className="mt-4 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F3F5F8] dark:bg-[#0B1117]">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-sm text-slate-900 dark:text-slate-100 truncate">
                          {entry.security === 'OPEN'
                            ? 'Tanpa kata sandi'
                            : isRevealed
                              ? entry.password
                              : '••••••••••••'}
                        </p>
                      </div>

                      {entry.security !== 'OPEN' && (
                        <div className="flex items-center shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleReveal(entry.id)}
                            aria-label={isRevealed ? 'Sembunyikan sandi' : 'Lihat sandi'}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            {isRevealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => onCopyPassword(entry)}
                            aria-label={`Salin sandi ${entry.ssid}`}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#0F766E] dark:text-teal-400 hover:bg-teal-100/60 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Metadata lines */}
                    <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400 flex-1">
                      <p className="tabular-nums">
                        {entry.loginSuccessVerified ? 'Login sukses' : 'Belum diverifikasi'}
                        <span aria-hidden="true"> · </span>
                        {formattedDate}
                        <span aria-hidden="true"> · </span>
                        {entry.connectCount}x
                      </p>
                      {entry.location && (
                        <p className="truncate text-slate-600 dark:text-slate-300">{entry.location}</p>
                      )}
                      {entry.notes && (
                        <p className="line-clamp-2 text-slate-500 dark:text-slate-400">{entry.notes}</p>
                      )}
                    </div>

                    {/* Action footer */}
                    {isConfirmingDelete ? (
                      <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          Hapus jaringan ini?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onDelete(entry.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
                        <button
                          type="button"
                          onClick={() => onConnect(entry)}
                          className="w-full min-h-[42px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Wifi className="w-4 h-4" />
                          <span>Hubungkan</span>
                        </button>

                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onShowQr(entry)}
                              className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <QrCode className="w-4 h-4" />
                              <span>QR</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onMarkConnected(entry.id)}
                              title="Catat berhasil terhubung hari ini"
                              className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-[#0F766E] dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Terhubung</span>
                            </button>
                          </div>

                          <div className="flex items-center">
                            <button
                              type="button"
                              onClick={() => onEdit(entry)}
                              aria-label={`Edit ${entry.ssid}`}
                              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              aria-label={`Hapus ${entry.ssid}`}
                              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
