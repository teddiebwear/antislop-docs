import React, { useCallback, useEffect, useState } from 'react';
import { HardDrive, Loader2, RefreshCw, RotateCcw, Save, X } from 'lucide-react';
import type { ThesisDocument } from '../types/thesis';
import {
  listLocalBackupFiles,
  loadLocalBackupFile,
  LocalBackupEntry,
  saveLocalBackupFile,
} from '../utils/backup';

interface BackupModalProps {
  currentDocument: ThesisDocument;
  onRestoreDocument: (doc: ThesisDocument) => void;
  onClose: () => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  currentDocument,
  onRestoreDocument,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restoringFile, setRestoringFile] = useState<string | null>(null);
  const [backupDir, setBackupDir] = useState('');
  const [files, setFiles] = useState<LocalBackupEntry[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refreshList = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await listLocalBackupFiles();
    if (!res) {
      setError(
        'Bridge lokal tidak aktif. Jalankan "npm run dev" atau "npm run mcp:bridge" untuk mengakses folder backup lokal (~/.antislop-backups).'
      );
      setFiles([]);
    } else {
      setBackupDir(res.backupDir);
      setFiles(res.files);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refreshList();
  }, [refreshList]);

  const handleSaveNow = async () => {
    setSaving(true);
    setMessage('');
    setError('');
    const res = await saveLocalBackupFile(currentDocument);
    if (res?.saved) {
      setMessage(`Backup berhasil dibuat: ${res.fileName}`);
      await refreshList();
    } else {
      setError('Gagal membuat backup lokal. Pastikan bridge lokal aktif.');
    }
    setSaving(false);
  };

  const handleRestore = async (fileName: string) => {
    setRestoringFile(fileName);
    setError('');
    setMessage('');
    const data = await loadLocalBackupFile(fileName);
    setRestoringFile(null);
    if (!data?.document) {
      setError(`Gagal membaca isi backup "${fileName}".`);
      return;
    }
    onRestoreDocument(data.document);
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-xl max-h-[82vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <HardDrive className="w-4 h-4 text-[#0B57D0] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-stone-900">
                Manajer & Pemulihan Auto-Backup Lokal
              </h2>
              {backupDir && (
                <p className="text-[10px] font-mono text-stone-500 truncate">{backupDir}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 bg-stone-50 border-b border-stone-200 flex items-center justify-between gap-2">
          <span className="text-[11px] text-stone-600">
            Auto-backup berjalan otomatis tiap 5 menit (maks. 20 file per proyek).
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void refreshList()}
              disabled={loading}
              className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-600 cursor-pointer"
              title="Muat ulang daftar"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleSaveNow()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Backup Sekarang
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
          {message && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
              {message}
            </div>
          )}
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-xs text-stone-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Memuat daftar backup lokal…
            </div>
          ) : files.length === 0 ? (
            <div className="py-10 text-center text-xs text-stone-500">
              Belum ada file backup lokal. Klik <strong>Backup Sekarang</strong> untuk membuat cadangan pertama.
            </div>
          ) : (
            files.map((item) => (
              <div
                key={item.fileName}
                className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 px-3.5 py-2.5 bg-white hover:border-stone-300"
              >
                <div className="min-w-0">
                  <div className="text-xs font-mono font-semibold text-stone-800 truncate">
                    {item.fileName}
                  </div>
                  <div className="text-[10px] text-stone-500 mt-0.5">
                    {new Date(item.updatedAt).toLocaleString('id-ID')} ·{' '}
                    {(item.sizeBytes / 1024).toFixed(1)} KB
                  </div>
                </div>
                <button
                  type="button"
                  disabled={restoringFile === item.fileName}
                  onClick={() => void handleRestore(item.fileName)}
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-700 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                >
                  {restoringFile === item.fileName ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3 h-3" />
                  )}
                  Pulihkan
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
