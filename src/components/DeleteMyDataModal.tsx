import React, { useState } from 'react';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';

interface DeleteMyDataModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmDeleteAll: () => Promise<void>;
}

export const DeleteMyDataModal: React.FC<DeleteMyDataModalProps> = ({
  open,
  onClose,
  onConfirmDeleteAll,
}) => {
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirmDeleteAll();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-my-data-title"
      aria-describedby="delete-my-data-desc"
    >
      <div className="w-full max-w-md rounded-2xl border border-red-500/35 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#1A2542]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-red-500/12 border border-red-500/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4.5 h-4.5 text-red-600 dark:text-red-400" />
            </div>
            <h2
              id="delete-my-data-title"
              className="text-base font-bold font-display text-slate-950 dark:text-white truncate"
            >
              Delete All My Data?
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors shrink-0"
            aria-label="Cancel delete data"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <p
            id="delete-my-data-desc"
            className="text-sm text-slate-700 dark:text-[#C5D2E8] leading-relaxed break-words"
          >
            This will permanently delete all your chats, your saved API Key, and all settings from
            this device. This cannot be undone.
          </p>

          <div className="rounded-xl border border-slate-200 dark:border-[#1A2542] bg-slate-50 dark:bg-[#0F172A] p-3 text-xs text-slate-600 dark:text-[#9BB0D4] space-y-1">
            <div className="font-semibold text-slate-800 dark:text-[#E2EAF7]">
              Removed immediately from this device:
            </div>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>All chat history and saved conversations</li>
              <li>Saved Gemini &amp; OpenAI API keys</li>
              <li>Name, email cache, theme, memories &amp; preferences</li>
              <li>All localStorage, sessionStorage &amp; IndexedDB data</li>
            </ul>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0D1528] hover:bg-slate-50 dark:hover:bg-[#141F3A] text-sm font-semibold text-slate-700 dark:text-[#DCE5F5] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirm()}
              className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Trash2 className="w-4 h-4 shrink-0" />
              )}
              <span>{busy ? 'Deleting...' : 'Yes, Delete Everything'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
