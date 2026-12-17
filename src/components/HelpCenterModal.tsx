import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  Download,
  ExternalLink,
  FileCheck2,
  FolderLock,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Keyboard,
  Loader2,
  Mail,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import {
  deletePrivateAsset,
  fetchExternalStorageStatus,
  fetchPrivateSignedDownloadUrl,
  listPrivateAssets,
  uploadPrivateAsset,
  type ExternalStorageStatusResponse,
  type PrivateAssetSummary,
} from '../lib/assetRegistry';
import { openSafeExternalUrl } from '../lib/safeExternalNav';
import { PLAY_STORE_CONTACT_EMAIL, PLAY_STORE_CONTACT_MAILTO } from '../lib/playStoreCompliance';

interface HelpCenterModalProps {
  open: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  onOpenTutorial: () => void;
  onOpenShortcuts: () => void;
  onOpenSettings: (tab?: 'general' | 'memory' | 'models' | 'voice' | 'financials') => void;
  onOpenShop: (tab?: 'store' | 'compare' | 'plan') => void;
  onOpenFeedback: () => void;
  onOpenOfflineHub: () => void;
  onOpenGamePilot: () => void;
  onNotify?: (msg: string) => void;
}

type HelpCategoryId = 'all' | 'getting_started' | 'ai_tools' | 'offline_storage' | 'billing_account';

interface HelpTopic {
  id: string;
  category: Exclude<HelpCategoryId, 'all'>;
  title: string;
  summary: string;
  steps: string[];
  actionLabel?: string;
  onAction?: () => void;
}

export const HelpCenterModal: React.FC<HelpCenterModalProps> = ({
  open,
  onClose,
  isSignedIn,
  onOpenTutorial,
  onOpenShortcuts,
  onOpenSettings,
  onOpenShop,
  onOpenFeedback,
  onOpenOfflineHub,
  onOpenGamePilot,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<HelpCategoryId>('all');
  const [storageStatus, setStorageStatus] = useState<ExternalStorageStatusResponse | null>(null);
  const [storageLoading, setStorageLoading] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [privateAssets, setPrivateAssets] = useState<PrivateAssetSummary[]>([]);
  const [uploadingPrivate, setUploadingPrivate] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadStorageDetails = async () => {
    setStorageLoading(true);
    setStorageError(null);
    try {
      const status = await fetchExternalStorageStatus();
      setStorageStatus(status);
      if (isSignedIn) {
        const list = await listPrivateAssets().catch(() => []);
        setPrivateAssets(list);
      } else {
        setPrivateAssets([]);
      }
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Unable to reach storage telemetry endpoint.');
    } finally {
      setStorageLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setQuery('');
    void loadStorageDetails();
  }, [open, isSignedIn]);

  const topics = useMemo<HelpTopic[]>(
    () => [
      {
        id: 'quick-start-tutorial',
        category: 'getting_started',
        title: 'Quick Start & Optional Walkthrough',
        summary: 'Launch an interactive tour covering Chat Modes, Studio, Research, Voice, and Privacy in under 60 seconds.',
        steps: [
          'Press Ctrl+K (or Cmd+K on Mac) anytime to jump directly to any workspace tool, saved prompt, or recent conversation.',
          'Switch modes above the composer between Instant, Thinking, Deep Research, Code Studio, Study, Creative, and Data.',
          'Toggle ambient focus music or mute UI sound effects inside Settings -> Appearance & Sound.',
        ],
        actionLabel: 'Launch Interactive Tutorial',
        onAction: () => {
          onClose();
          onOpenTutorial();
        },
      },
      {
        id: 'keyboard-shortcuts',
        category: 'getting_started',
        title: 'Keyboard Shortcuts & Power Commands',
        summary: 'Navigate faster with slash commands (/map, /research, /code) and global keyboard shortcuts.',
        steps: [
          'Ctrl+K opens Search & Command Palette across chats and tools.',
          'Ctrl+/ opens the live Keyboard Shortcuts Cheat Sheet.',
          'Type /map inside chat to open interactive live Google Maps cards with directions.',
        ],
        actionLabel: 'View Keyboard Shortcuts',
        onAction: () => {
          onClose();
          onOpenShortcuts();
        },
      },
      {
        id: 'byok-keys-models',
        category: 'ai_tools',
        title: 'API Keys, OpenRouter, Gemini & OpenAI Selection',
        summary: 'Strict separation between Owner, Guest, and user Bring-Your-Own-Key (BYOK) routing with encrypted vault support.',
        steps: [
          'Open Settings -> Models & Keys to connect your personal Gemini, OpenAI, or OpenRouter key.',
          'Guest mode uses dedicated platform guest routing without exposing owner keys or admin panels.',
          'Keys saved in your vault are encrypted server-side and never embedded into client builds.',
        ],
        actionLabel: 'Open Models & Keys',
        onAction: () => {
          onClose();
          onOpenSettings('models');
        },
      },
      {
        id: 'gamepilot-guide',
        category: 'ai_tools',
        title: 'ApexNova GamePilot (Premium Tactical & Visual Coach)',
        summary: 'Connect supported games via GSI/SDK, telemetry, or screen-capture analysis with zero anti-cheat violations.',
        steps: [
          'Open GamePilot from the sidebar, Command Palette, or URL /gamepilot.',
          'Select your game and official integration method (Official API, SDK/Mod, Telemetry, or Visual Screen Coach).',
          'Paid tier access is validated strictly on the backend before starting coaching sessions.',
        ],
        actionLabel: 'Open GamePilot Dashboard',
        onAction: () => {
          onClose();
          onOpenGamePilot();
        },
      },
      {
        id: 'offline-edge-mode',
        category: 'offline_storage',
        title: 'Offline-First Edge AI, Local Vault & Sync',
        summary: 'Keep solving math, writing code, viewing cached threads, and encrypting private notes even without internet.',
        steps: [
          'Cached conversations are sanitized and stored cleanly inside your browser Service Worker cache and wiped automatically on sign-out.',
          'Use Offline Vault & Notes to keep PBKDF2 + AES-256-GCM encrypted notes and auto-sync queued actions on reconnect.',
          'Static artwork and 3D template datasets are served from external CDN storage with lazy loading and offline fallbacks.',
        ],
        actionLabel: 'Open Offline Vault & Notes',
        onAction: () => {
          onClose();
          onOpenOfflineHub();
        },
      },
      {
        id: 'billing-restore',
        category: 'billing_account',
        title: 'Plans, Free Trials, Google Play Billing & Support',
        summary: 'Manage active plans, restore purchases across devices, or contact support directly.',
        steps: [
          'Open Shop & Passes (or visit /pricing) to compare plans, start a trial, or restore purchases.',
          'Google Play and UPI purchases verify server-side before unlocking tier entitlements.',
          `Need help? Email ${PLAY_STORE_CONTACT_EMAIL} or open Send Feedback directly inside the app.`,
        ],
        actionLabel: 'Open Plans & Billing',
        onAction: () => {
          onClose();
          onOpenShop('store');
        },
      },
    ],
    [onClose, onOpenGamePilot, onOpenOfflineHub, onOpenSettings, onOpenShop, onOpenShortcuts, onOpenTutorial]
  );

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    return topics.filter((t) => {
      if (category !== 'all' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [topics, category, query]);

  const handleUploadPrivateFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPrivate(true);
    setStorageError(null);
    try {
      const res = await uploadPrivateAsset(file);
      onNotify?.(`Uploaded private file "${res.asset.originalName}" with expiring signed URL.`);
      await loadStorageDetails();
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Private upload failed.');
    } finally {
      setUploadingPrivate(false);
    }
  };

  const handleOpenPrivateSignedUrl = async (id: string) => {
    try {
      const url = await fetchPrivateSignedDownloadUrl(id, 300);
      openSafeExternalUrl(url);
      onNotify?.('Generated temporary 5-minute signed download link.');
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Unable to generate signed download link.');
    }
  };

  const handleDeletePrivate = async (id: string) => {
    try {
      await deletePrivateAsset(id);
      setPrivateAssets((prev) => prev.filter((item) => item.id !== id));
      onNotify?.('Deleted private asset.');
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to delete private asset.');
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ApexNova AI Help & Documentation Center"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] sm:max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-slate-900 dark:text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-[#18223C] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2E7BFF]/15 text-[#2E7BFF]">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold truncate">
                ApexNova AI Help &amp; Documentation Center
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Guides, Keyboard Shortcuts, External Storage Status &amp; Direct Support (/help)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Help Center"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:bg-slate-100 dark:hover:bg-[#131E38] text-slate-500 dark:text-[#94A3C2]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search + Filter Controls */}
        <div className="border-b border-slate-200 dark:border-[#18223C] px-5 py-3 space-y-3 bg-slate-50/70 dark:bg-[#0C1428]">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search help guides, shortcuts, billing, GamePilot, offline storage..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm focus:outline-none focus:border-[#2E7BFF]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All Guides' },
                { id: 'getting_started', label: 'Getting Started' },
                { id: 'ai_tools', label: 'AI & GamePilot' },
                { id: 'offline_storage', label: 'Offline & Storage' },
                { id: 'billing_account', label: 'Billing & Support' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                  category === tab.id
                    ? 'bg-[#2E7BFF] text-white'
                    : 'bg-white dark:bg-[#101930] border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#9BB0D4] hover:border-[#2E7BFF]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Quick Support Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTutorial();
              }}
              className="min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] bg-slate-50/70 dark:bg-[#0E162B] text-left flex items-center gap-2 text-xs font-semibold"
            >
              <GraduationCap className="w-4 h-4 text-[#2E7BFF] shrink-0" />
              <span>Interactive Tour</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenShortcuts();
              }}
              className="min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] bg-slate-50/70 dark:bg-[#0E162B] text-left flex items-center gap-2 text-xs font-semibold"
            >
              <Keyboard className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Shortcuts (Ctrl+/)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFeedback();
              }}
              className="min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] bg-slate-50/70 dark:bg-[#0E162B] text-left flex items-center gap-2 text-xs font-semibold"
            >
              <MessageSquarePlus className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Send Feedback</span>
            </button>
            <a
              href={PLAY_STORE_CONTACT_MAILTO}
              className="min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] bg-slate-50/70 dark:bg-[#0E162B] text-left flex items-center gap-2 text-xs font-semibold"
            >
              <Mail className="w-4 h-4 text-purple-500 shrink-0" />
              <span className="truncate">Email Support</span>
            </a>
          </div>

          {/* Topics Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredTopics.map((topic) => (
              <div
                key={topic.id}
                className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/60 dark:bg-[#0D1529] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{topic.title}</h3>
                    <BookOpen className="w-4 h-4 text-[#2E7BFF] shrink-0 mt-0.5" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#9BB0D4] leading-relaxed">
                    {topic.summary}
                  </p>
                  <ul className="space-y-1.5 pt-1">
                    {topic.steps.map((step, i) => (
                      <li key={i} className="text-[11px] text-slate-600 dark:text-[#B4C3DF] flex items-start gap-2">
                        <span className="font-mono text-[#2E7BFF] font-bold shrink-0">{i + 1}.</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {topic.actionLabel && topic.onAction && (
                  <button
                    type="button"
                    onClick={topic.onAction}
                    className="min-h-[40px] w-full px-3 rounded-lg bg-[#2E7BFF]/12 hover:bg-[#2E7BFF] text-[#1D64E8] dark:text-[#7EB0FF] hover:text-white text-xs font-semibold transition-colors"
                  >
                    {topic.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>

          {filteredTopics.length === 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] p-6 text-center text-xs text-slate-500">
              No matching help guides for "{query}". Try clearing the search filter or email{' '}
              <a href={PLAY_STORE_CONTACT_MAILTO} className="text-[#2E7BFF] underline">
                {PLAY_STORE_CONTACT_EMAIL}
              </a>
              .
            </div>
          )}

          {/* External Hosting, Runtime Asset CDN & Private Signed Files */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/70 dark:bg-[#0C1428] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#2E7BFF]" />
                <span className="text-sm font-bold">External Asset Hosting &amp; Signed Storage</span>
              </div>
              <button
                type="button"
                onClick={() => void loadStorageDetails()}
                disabled={storageLoading}
                className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${storageLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {storageError && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500 dark:text-red-300">
                {storageError}
              </div>
            )}

            {storageStatus && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#090F1E] p-3">
                  <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">Active Host Provider</div>
                  <div className="font-bold mt-0.5 uppercase text-[#2E7BFF]">
                    {storageStatus.activeProvider === 'local'
                      ? 'Origin Runtime (/api/assets/public)'
                      : storageStatus.activeProvider}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#090F1E] p-3">
                  <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">Unbundled Public Assets</div>
                  <div className="font-bold mt-0.5 tabular-nums">
                    {storageStatus.publicAssetsCount} assets ({(storageStatus.publicAssetsBytes / (1024 * 1024)).toFixed(2)} MB)
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#090F1E] p-3">
                  <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">Signed Private Vault</div>
                  <div className="font-bold mt-0.5 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>
                      {storageStatus.privateSigningMode === 'configured_secret'
                        ? 'Configured HMAC Key'
                        : 'Runtime HMAC Session Key'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {storageStatus && !storageStatus.externalCdnConfigured && storageStatus.missingEnvVars.length > 0 && (
              <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                External CDN credentials not set yet ({storageStatus.missingEnvVars.join(', ')}). Public assets are safely served outside the main JS bundle via{' '}
                <code>/api/assets/public/*</code> with ETag and immutable cache headers.
              </p>
            )}

            {/* Private Signed Asset Upload & Ownership Vault */}
            <div className="pt-2 border-t border-slate-200 dark:border-[#1C2742] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <FolderLock className="w-4 h-4 text-emerald-500" />
                  <span>Private Signed Asset Vault (Owner-Only Expire Links)</span>
                </div>
                {isSignedIn ? (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      accept=".png,.jpg,.jpeg,.webp,.avif,.pdf,.txt,.csv,.json,.mp3,.wav,.mp4,.webm"
                      onChange={handleUploadPrivateFile}
                    />
                    <button
                      type="button"
                      disabled={uploadingPrivate}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[38px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {uploadingPrivate ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Upload Private File</span>
                    </button>
                  </>
                ) : (
                  <span className="text-[11px] text-slate-500">Sign in to upload &amp; sign private files</span>
                )}
              </div>

              {isSignedIn && privateAssets.length > 0 && (
                <div className="space-y-1.5">
                  {privateAssets.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#090F1E] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileCheck2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span className="font-medium truncate">{item.originalName}</span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {(item.sizeBytes / 1024).toFixed(1)} KB
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleOpenPrivateSignedUrl(item.id)}
                          className="min-h-[34px] px-2.5 rounded-md bg-slate-100 dark:bg-[#131E38] hover:text-[#2E7BFF] font-semibold inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Signed Link</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePrivate(item.id)}
                          aria-label="Delete private asset"
                          className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-[#18223C] px-5 py-3 text-xs text-slate-500 dark:text-[#8E9FBE]">
          <span>
            Need account or billing help? Reach{' '}
            <a href={PLAY_STORE_CONTACT_MAILTO} className="text-[#2E7BFF] font-medium hover:underline">
              {PLAY_STORE_CONTACT_EMAIL}
            </a>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-[#14203B] text-white font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
