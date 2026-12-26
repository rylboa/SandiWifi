/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FolderArchive,
  Lock,
  Moon,
  QrCode,
  ShieldCheck,
  Sun,
  Wifi,
  AlertCircle,
} from 'lucide-react';
import type {
  AppTab,
  EncryptedEnvelope,
  ExportLogItem,
  VaultPayload,
  VaultPreferences,
  WifiEntry,
} from './types/wifi';
import {
  createEncryptedEnvelope,
  decryptEnvelope,
  encryptWithKey,
} from './lib/crypto';
import {
  clearEncryptedEnvelope,
  loadEncryptedEnvelope,
  loadPreferences,
  loadTheme,
  saveEncryptedEnvelope,
  savePreferences,
  saveTheme,
} from './lib/storage';
import { mergeWifiEntries } from './lib/exportUtils';
import { LockScreen } from './components/LockScreen';
import { VaultView } from './components/VaultView';
import { ScanWifiView } from './components/ScanWifiView';
import { ExportImportView } from './components/ExportImportView';
import { AndroidProjectView } from './components/AndroidProjectView';
import { SecurityView } from './components/SecurityView';
import { WifiFormModal } from './components/WifiFormModal';
import { WifiQrModal } from './components/WifiQrModal';
import { WifiConnectModal } from './components/WifiConnectModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

interface ToastState {
  id: number;
  message: string;
  type: 'success' | 'error';
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [preferences, setPreferences] = useState<VaultPreferences>(() => loadPreferences());
  const [envelope, setEnvelope] = useState<EncryptedEnvelope | null>(() => loadEncryptedEnvelope());
  const [isUnlocked, setIsUnlocked] = useState(false);

  // Decrypted vault state (kept strictly in memory while unlocked)
  const [entries, setEntries] = useState<WifiEntry[]>([]);
  const [exportHistory, setExportHistory] = useState<ExportLogItem[]>([]);

  // Active crypto session refs (never written to storage)
  const keyRef = useRef<CryptoKey | null>(null);
  const saltRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const iterationsRef = useRef<number>(210_000);
  const autoLockTimerRef = useRef<number | null>(null);
  const clipboardTimerRef = useRef<number | null>(null);

  // UI state
  const [activeTab, setActiveTab] = useState<AppTab>('vault');
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Partial<WifiEntry> | null>(null);
  const [qrEntry, setQrEntry] = useState<WifiEntry | null>(null);
  const [connectEntry, setConnectEntry] = useState<WifiEntry | null>(null);
  const [connectAutoCopied, setConnectAutoCopied] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, message, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      saveTheme(next);
      return next;
    });
  }, []);

  const lockVault = useCallback(() => {
    keyRef.current = null;
    saltRef.current = null;
    setEntries([]);
    setExportHistory([]);
    setEditingEntry(null);
    setQrEntry(null);
    setConnectEntry(null);
    setConnectAutoCopied(false);
    setFormOpen(false);
    setIsUnlocked(false);
    setActiveTab('vault');
    if (autoLockTimerRef.current) {
      window.clearTimeout(autoLockTimerRef.current);
      autoLockTimerRef.current = null;
    }
  }, []);

  // Auto-lock timer based on inactivity
  useEffect(() => {
    if (!isUnlocked || preferences.autoLockMinutes === 0) return;

    const resetTimer = () => {
      if (autoLockTimerRef.current) window.clearTimeout(autoLockTimerRef.current);
      autoLockTimerRef.current = window.setTimeout(() => {
        lockVault();
        notify('Brankas dikunci otomatis karena tidak aktif.');
      }, preferences.autoLockMinutes * 60 * 1000);
    };

    resetTimer();
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));

    return () => {
      if (autoLockTimerRef.current) window.clearTimeout(autoLockTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [isUnlocked, preferences.autoLockMinutes, lockVault, notify]);

  useEffect(() => {
    return () => {
      if (clipboardTimerRef.current) window.clearTimeout(clipboardTimerRef.current);
    };
  }, []);

  const persistVault = useCallback(
    async (nextEntries: WifiEntry[], nextHistory: ExportLogItem[]) => {
      if (!keyRef.current || !saltRef.current) {
        throw new Error('Brankas terkunci.');
      }
      const payload: VaultPayload = {
        entries: nextEntries,
        exportHistory: nextHistory,
        updatedAt: new Date().toISOString(),
      };
      const nextEnvelope = await encryptWithKey(
        payload,
        keyRef.current,
        saltRef.current,
        iterationsRef.current
      );
      saveEncryptedEnvelope(nextEnvelope);
      setEnvelope(nextEnvelope);
      setEntries(nextEntries);
      setExportHistory(nextHistory);
    },
    []
  );

  const handleSetupVault = useCallback(async (masterPassword: string) => {
    const payload: VaultPayload = {
      entries: [],
      exportHistory: [],
      updatedAt: new Date().toISOString(),
    };
    const { envelope: created, key, salt } = await createEncryptedEnvelope(payload, masterPassword);
    saveEncryptedEnvelope(created);
    keyRef.current = key;
    saltRef.current = salt;
    iterationsRef.current = created.iterations;
    setEnvelope(created);
    setEntries([]);
    setExportHistory([]);
    setIsUnlocked(true);
    notify('Brankas terenkripsi berhasil dibuat.');
  }, [notify]);

  const handleUnlockVault = useCallback(
    async (masterPassword: string): Promise<boolean> => {
      if (!envelope) return false;
      try {
        const { payload, key, salt } = await decryptEnvelope(envelope, masterPassword);
        keyRef.current = key;
        saltRef.current = salt;
        iterationsRef.current = envelope.iterations;
        setEntries(payload.entries);
        setExportHistory(payload.exportHistory);
        setIsUnlocked(true);
        return true;
      } catch {
        return false;
      }
    },
    [envelope]
  );

  const handleRestoreEnvelope = useCallback(
    async (backup: EncryptedEnvelope, masterPassword: string) => {
      const { payload, key, salt } = await decryptEnvelope(backup, masterPassword);
      saveEncryptedEnvelope(backup);
      keyRef.current = key;
      saltRef.current = salt;
      iterationsRef.current = backup.iterations;
      setEnvelope(backup);
      setEntries(payload.entries);
      setExportHistory(payload.exportHistory);
      setIsUnlocked(true);
      notify(`Brankas dipulihkan (${payload.entries.length} jaringan Wi-Fi).`);
    },
    [notify]
  );

  const handleVerifyPassword = useCallback(
    async (masterPassword: string): Promise<boolean> => {
      if (!envelope) return false;
      try {
        await decryptEnvelope(envelope, masterPassword);
        return true;
      } catch {
        return false;
      }
    },
    [envelope]
  );

  const handleChangeMasterPassword = useCallback(
    async (currentPassword: string, nextPassword: string): Promise<boolean> => {
      if (!envelope) return false;
      try {
        const { payload } = await decryptEnvelope(envelope, currentPassword);
        const { envelope: updated, key, salt } = await createEncryptedEnvelope(
          payload,
          nextPassword
        );
        saveEncryptedEnvelope(updated);
        keyRef.current = key;
        saltRef.current = salt;
        iterationsRef.current = updated.iterations;
        setEnvelope(updated);
        return true;
      } catch {
        return false;
      }
    },
    [envelope]
  );

  const handleSaveEntry = useCallback(
    async (data: Omit<WifiEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const now = new Date().toISOString();
      let nextEntries: WifiEntry[];

      if (data.id) {
        nextEntries = entries.map((item) =>
          item.id === data.id
            ? {
                ...item,
                ...data,
                id: item.id,
                createdAt: item.createdAt,
                updatedAt: now,
              }
            : item
        );
      } else {
        const newEntry: WifiEntry = {
          ...data,
          id: crypto.randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        nextEntries = [newEntry, ...entries];
      }

      await persistVault(nextEntries, exportHistory);
      notify(data.id ? 'Perubahan sandi Wi-Fi disimpan.' : `Jaringan "${data.ssid}" berhasil dienkripsi & disimpan.`);
    },
    [entries, exportHistory, persistVault, notify]
  );

  const handleDeleteEntry = useCallback(
    async (id: string) => {
      const nextEntries = entries.filter((e) => e.id !== id);
      await persistVault(nextEntries, exportHistory);
      notify('Jaringan Wi-Fi dihapus dari brankas.');
    },
    [entries, exportHistory, persistVault, notify]
  );

  const handleToggleFavorite = useCallback(
    async (id: string) => {
      const nextEntries = entries.map((e) =>
        e.id === id ? { ...e, favorite: !e.favorite, updatedAt: new Date().toISOString() } : e
      );
      await persistVault(nextEntries, exportHistory);
    },
    [entries, exportHistory, persistVault]
  );

  const handleMarkConnected = useCallback(
    async (id: string) => {
      const now = new Date().toISOString();
      const target = entries.find((e) => e.id === id);
      const nextEntries = entries.map((e) =>
        e.id === id
          ? {
              ...e,
              loginSuccessVerified: true,
              lastConnectedAt: now,
              connectCount: e.connectCount + 1,
              updatedAt: now,
            }
          : e
      );
      await persistVault(nextEntries, exportHistory);
      if (target) {
        notify(`"${target.ssid}" ditandai berhasil terhubung hari ini.`);
      }
    },
    [entries, exportHistory, persistVault, notify]
  );

  const handleCopyPassword = useCallback(
    async (entry: WifiEntry) => {
      try {
        await navigator.clipboard.writeText(entry.password);
        notify(
          preferences.autoClearClipboard
            ? `Sandi "${entry.ssid}" disalin (dihapus otomatis 30 dtk).`
            : `Sandi "${entry.ssid}" disalin ke clipboard.`
        );
        if (clipboardTimerRef.current) window.clearTimeout(clipboardTimerRef.current);
        if (preferences.autoClearClipboard) {
          clipboardTimerRef.current = window.setTimeout(() => {
            navigator.clipboard.writeText('').catch(() => {});
          }, 30_000);
        }
      } catch {
        notify('Gagal menyalin sandi ke clipboard.', 'error');
      }
    },
    [preferences.autoClearClipboard, notify]
  );

  const handleOpenConnect = useCallback(
    async (entry: WifiEntry) => {
      setConnectAutoCopied(false);
      setConnectEntry(entry);
      if (entry.security !== 'OPEN' && entry.password) {
        try {
          await navigator.clipboard.writeText(entry.password);
          setConnectAutoCopied(true);
          if (clipboardTimerRef.current) window.clearTimeout(clipboardTimerRef.current);
          if (preferences.autoClearClipboard) {
            clipboardTimerRef.current = window.setTimeout(() => {
              navigator.clipboard.writeText('').catch(() => {});
            }, 30_000);
          }
        } catch {
          setConnectAutoCopied(false);
        }
      }
    },
    [preferences.autoClearClipboard]
  );

  const handleRecordExport = useCallback(
    async (format: ExportLogItem['format'], count: number) => {
      const logItem: ExportLogItem = {
        id: crypto.randomUUID(),
        format,
        count,
        createdAt: new Date().toISOString(),
      };
      const nextHistory = [logItem, ...exportHistory].slice(0, 20);
      await persistVault(entries, nextHistory);
    },
    [entries, exportHistory, persistVault]
  );

  const handleImportEntries = useCallback(
    async (incoming: WifiEntry[], mode: 'merge' | 'replace') => {
      const merged = mergeWifiEntries(entries, incoming, mode);
      await persistVault(merged.entries, exportHistory);
      return { added: merged.added, updated: merged.updated };
    },
    [entries, exportHistory, persistVault]
  );

  const handleUpdatePreferences = useCallback((prefs: VaultPreferences) => {
    setPreferences(prefs);
    savePreferences(prefs);
  }, []);

  const handleResetVault = useCallback(() => {
    clearEncryptedEnvelope();
    setEnvelope(null);
    lockVault();
    notify('Seluruh data brankas telah dihapus dari perangkat ini.');
  }, [lockVault, notify]);

  const openAddModal = () => {
    setEditingEntry(null);
    setFormOpen(true);
  };

  if (!isUnlocked) {
    return (
      <>
        <LockScreen
          hasExistingVault={envelope !== null}
          entryCountHint={envelope?.entryCountHint ?? 0}
          lastSavedAt={envelope?.savedAt ?? null}
          theme={theme}
          onToggleTheme={toggleTheme}
          onSetupVault={handleSetupVault}
          onUnlockVault={handleUnlockVault}
          onRestoreEnvelope={handleRestoreEnvelope}
        />
        <OfflineIndicator />
        {toast && <ToastBanner toast={toast} />}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F5F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white dark:bg-[#131B24] border-r border-slate-200 dark:border-slate-800 p-5">
        <div className="flex items-center gap-2.5 pb-6">
          <div className="w-8 h-8 rounded-lg bg-[#0F766E] flex items-center justify-center text-white shrink-0">
            <ShieldCheck className="w-4.5 h-4.5" />
          </div>
          <span className="text-base font-bold tracking-tight">SandiWiFi</span>
        </div>

        <nav className="space-y-1 flex-1" aria-label="Menu utama">
          <SidebarNavButton
            active={activeTab === 'vault'}
            onClick={() => setActiveTab('vault')}
            icon={<Wifi className="w-4.5 h-4.5" />}
            label="Brankas Wi-Fi"
            count={entries.length}
          />
          <SidebarNavButton
            active={activeTab === 'scan'}
            onClick={() => setActiveTab('scan')}
            icon={<QrCode className="w-4.5 h-4.5" />}
            label="Pindai & Simpan"
          />
          <SidebarNavButton
            active={activeTab === 'export'}
            onClick={() => setActiveTab('export')}
            icon={<Download className="w-4.5 h-4.5" />}
            label="Ekspor & Impor"
          />
          <SidebarNavButton
            active={activeTab === 'apk'}
            onClick={() => setActiveTab('apk')}
            icon={<FolderArchive className="w-4.5 h-4.5" />}
            label="Proyek APK"
          />
          <SidebarNavButton
            active={activeTab === 'security'}
            onClick={() => setActiveTab('security')}
            icon={<ShieldCheck className="w-4.5 h-4.5" />}
            label="Keamanan"
          />
        </nav>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={lockVault}
            className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Kunci Brankas</span>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Sticky Top Bar (52px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] pt-safe bg-white/95 dark:bg-[#131B24]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <div className="w-7 h-7 rounded-lg bg-[#0F766E] flex items-center justify-center text-white">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight">SandiWiFi</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={lockVault}
            aria-label="Kunci brankas"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {activeTab === 'vault' && (
            <VaultView
              entries={entries}
              onAddNew={openAddModal}
              onEdit={(entry) => {
                setEditingEntry(entry);
                setFormOpen(true);
              }}
              onDelete={handleDeleteEntry}
              onToggleFavorite={handleToggleFavorite}
              onMarkConnected={handleMarkConnected}
              onCopyPassword={handleCopyPassword}
              onConnect={handleOpenConnect}
              onShowQr={(entry) => setQrEntry(entry)}
              onGoToImport={() => setActiveTab('export')}
              onGoToScan={() => setActiveTab('scan')}
            />
          )}

          {activeTab === 'scan' && (
            <ScanWifiView
              existingEntries={entries}
              onQuickSave={handleSaveEntry}
              onOpenManualForm={(prefill) => {
                setEditingEntry(prefill ?? null);
                setFormOpen(true);
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'export' && (
            <ExportImportView
              entries={entries}
              exportHistory={exportHistory}
              currentEnvelope={envelope}
              onVerifyPassword={handleVerifyPassword}
              onRecordExport={handleRecordExport}
              onImportEntries={handleImportEntries}
              onNotify={notify}
            />
          )}

          {activeTab === 'apk' && <AndroidProjectView onNotify={notify} />}

          {activeTab === 'security' && (
            <SecurityView
              envelope={envelope}
              preferences={preferences}
              onUpdatePreferences={handleUpdatePreferences}
              onChangeMasterPassword={handleChangeMasterPassword}
              onLockNow={lockVault}
              onResetVault={handleResetVault}
              onNotify={notify}
            />
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation (60px) */}
      <nav
        aria-label="Navigasi bawah"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#131B24]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px] items-center">
          <MobileTabButton
            active={activeTab === 'vault'}
            onClick={() => setActiveTab('vault')}
            icon={<Wifi className="w-5 h-5" />}
            label="Brankas"
          />
          <MobileTabButton
            active={activeTab === 'scan'}
            onClick={() => setActiveTab('scan')}
            icon={<QrCode className="w-5 h-5" />}
            label="Pindai"
          />
          <MobileTabButton
            active={activeTab === 'export'}
            onClick={() => setActiveTab('export')}
            icon={<Download className="w-5 h-5" />}
            label="Ekspor"
          />
          <MobileTabButton
            active={activeTab === 'apk'}
            onClick={() => setActiveTab('apk')}
            icon={<FolderArchive className="w-5 h-5" />}
            label="APK"
          />
          <MobileTabButton
            active={activeTab === 'security'}
            onClick={() => setActiveTab('security')}
            icon={<ShieldCheck className="w-5 h-5" />}
            label="Keamanan"
          />
        </div>
      </nav>

      {/* Modals */}
      {formOpen && (
        <WifiFormModal
          initialEntry={editingEntry}
          onSave={handleSaveEntry}
          onClose={() => {
            setFormOpen(false);
            setEditingEntry(null);
          }}
        />
      )}

      {qrEntry && (
        <WifiQrModal
          entry={qrEntry}
          onClose={() => setQrEntry(null)}
          onCopyPassword={handleCopyPassword}
        />
      )}

      {connectEntry && (
        <WifiConnectModal
          entry={connectEntry}
          autoCopied={connectAutoCopied}
          autoClearClipboard={preferences.autoClearClipboard}
          onCopyPassword={handleCopyPassword}
          onMarkConnected={handleMarkConnected}
          onClose={() => {
            setConnectEntry(null);
            setConnectAutoCopied(false);
          }}
          onNotify={notify}
        />
      )}

      <OfflineIndicator />
      {toast && <ToastBanner toast={toast} />}
    </div>
  );
}

function SidebarNavButton({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 text-sm font-medium transition-colors cursor-pointer ${
        active
          ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-400'
          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
      }`}
    >
      <span className="flex items-center gap-2.5 truncate">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      {typeof count === 'number' && (
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {count}
        </span>
      )}
    </button>
  );
}

function MobileTabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center min-h-[48px] transition-colors cursor-pointer ${
        active
          ? 'text-[#0F766E] dark:text-teal-400'
          : 'text-slate-500 dark:text-slate-400'
      }`}
    >
      {icon}
      <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">{label}</span>
    </button>
  );
}

function ToastBanner({ toast }: { toast: ToastState }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-16 lg:top-6 right-4 left-4 sm:left-auto z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs font-medium shadow-lg animate-sheet-up ${
        toast.type === 'error'
          ? 'bg-rose-600 text-white'
          : 'bg-slate-900 dark:bg-teal-600 text-white'
      }`}
    >
      {toast.type === 'error' ? (
        <AlertCircle className="w-4 h-4 shrink-0" />
      ) : (
        <CheckCircle2 className="w-4 h-4 shrink-0" />
      )}
      <span>{toast.message}</span>
    </div>
  );
}
