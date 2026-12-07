import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  Info,
  Loader2,
  Lock,
  LogOut,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  EntitlementTier,
  ExperiencePreferences,
  SafetyObservabilityStats,
  UserSettings,
} from '../types/apex';

interface TrustCentreModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  userTier: EntitlementTier;
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  experiencePrefs: ExperiencePreferences;
  onUpdateExperiencePrefs: (next: ExperiencePreferences) => void;
  memoryCount: number;
  conversationCount: number;
  onExportAllData: () => void;
  onClearAllMemories: () => void;
  onClearLocalData: () => void;
  onRequestAccountDataWipe: () => Promise<void>;
  onSignOut: () => void;
  onOpenTerms: () => void;
  safetyStats?: SafetyObservabilityStats;
}

type TrustTab = 'privacy' | 'account' | 'deletion' | 'disclosures';

export const TrustCentreModal: React.FC<TrustCentreModalProps> = ({
  open,
  onClose,
  user,
  userTier,
  settings,
  onUpdateSettings,
  experiencePrefs,
  onUpdateExperiencePrefs,
  memoryCount,
  conversationCount,
  onExportAllData,
  onClearAllMemories,
  onClearLocalData,
  onRequestAccountDataWipe,
  onSignOut,
  onOpenTerms,
  safetyStats,
}) => {
  const [tab, setTab] = useState<TrustTab>('privacy');
  const [confirmText, setConfirmText] = useState('');
  const [wiping, setWiping] = useState(false);
  const [wipeDone, setWipeDone] = useState(false);

  if (!open) return null;

  const handleConfirmWipe = async () => {
    if (confirmText.trim().toUpperCase() !== 'DELETE' || wiping) return;
    setWiping(true);
    try {
      await onRequestAccountDataWipe();
      setWipeDone(true);
      setConfirmText('');
    } finally {
      setWiping(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ApexNova Trust Centre"
    >
      <div className="w-full sm:max-w-3xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-[#16213D] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/14 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold truncate">
                ApexNova Trust Centre
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Privacy controls · Data export · Deletion requests · Safety & AI transparency
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F3A]"
            aria-label="Close Trust Centre"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 dark:border-[#16213D] bg-slate-50/70 dark:bg-[#070C18] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'privacy' as const, label: 'Privacy Controls', icon: Lock },
            { id: 'account' as const, label: 'Account & Export', icon: UserCheck },
            { id: 'deletion' as const, label: 'Deletion Controls', icon: Trash2 },
            { id: 'disclosures' as const, label: 'AI Transparency & Safety', icon: Info },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#9AA9C6] hover:bg-slate-200/70 dark:hover:bg-[#141F3A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'privacy' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold">Pause Personalized Memory</div>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                    Temporarily pause saving new memories and using saved memories in replies—without deleting your existing {memoryCount} saved item{memoryCount === 1 ? '' : 's'}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateExperiencePrefs({
                      ...experiencePrefs,
                      memoryPaused: !experiencePrefs.memoryPaused,
                    })
                  }
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                    experiencePrefs.memoryPaused
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/35'
                      : 'border border-slate-300 dark:border-[#243459] text-slate-700 dark:text-[#D9E3F5]'
                  }`}
                >
                  {experiencePrefs.memoryPaused ? (
                    <>
                      <PlayCircle className="w-4 h-4" />
                      <span>Resume Memory</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-4 h-4" />
                      <span>Pause Memory</span>
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold">Automatic Memory Capture</div>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                    When enabled, ApexNova AI extracts only non-sensitive workflow preferences. Passwords, API keys, financial numbers, and private IDs are filtered out.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.memoryEnabled}
                  onClick={() =>
                    onUpdateSettings({ ...settings, memoryEnabled: !settings.memoryEnabled })
                  }
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    settings.memoryEnabled ? 'bg-[#2E7BFF]' : 'bg-slate-300 dark:bg-[#233154]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                      settings.memoryEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold">Adaptive Tone Mirroring & Warm Rapport</div>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                    Adapts conversational warmth and rhythm to match your style. Turn off anytime for a strictly neutral, utility-only tone.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={experiencePrefs.toneMirroring}
                  onClick={() =>
                    onUpdateExperiencePrefs({
                      ...experiencePrefs,
                      toneMirroring: !experiencePrefs.toneMirroring,
                    })
                  }
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    experiencePrefs.toneMirroring ? 'bg-[#2E7BFF]' : 'bg-slate-300 dark:bg-[#233154]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                      experiencePrefs.toneMirroring ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold">PII Privacy Shield (Pre-Send Redaction)</div>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                    Automatically detects and redacts API keys, private PEM blocks, payment card numbers, and national IDs (SSN/PAN) locally before prompts leave your browser.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={experiencePrefs.piiShieldEnabled}
                  onClick={() =>
                    onUpdateExperiencePrefs({
                      ...experiencePrefs,
                      piiShieldEnabled: !experiencePrefs.piiShieldEnabled,
                    })
                  }
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    experiencePrefs.piiShieldEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-[#233154]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                      experiencePrefs.piiShieldEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {safetyStats && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0B1224] p-4">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
                    Live Safety &amp; Grounding Observability
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">PII Items Shielded</div>
                      <div className="text-lg font-bold font-display text-emerald-600 dark:text-emerald-400">
                        {safetyStats.piiTokensShielded}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">RAG Chunks Cited</div>
                      <div className="text-lg font-bold font-display text-[#2E7BFF]">
                        {safetyStats.ragChunksCited}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Auto-Routed Turns</div>
                      <div className="text-lg font-bold font-display text-slate-900 dark:text-white">
                        {safetyStats.autoRoutedTurns}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Helpfulness Ratio</div>
                      <div className="text-lg font-bold font-display text-slate-900 dark:text-white">
                        {safetyStats.thumbsUp + safetyStats.thumbsDown > 0
                          ? `${Math.round(
                              (safetyStats.thumbsUp / (safetyStats.thumbsUp + safetyStats.thumbsDown)) * 100
                            )}%`
                          : '—'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-[#1B2745] p-4 text-xs text-slate-600 dark:text-[#9EB0D0] space-y-1.5 leading-relaxed">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Cloud className="w-4 h-4 text-[#2E7BFF]" />
                  <span>How your data is stored</span>
                </div>
                <p>
                  • <strong>Guest sessions</strong> keep conversations, projects, and settings in your browser’s local storage; a signed HttpOnly cookie tracks the 5-question daily guest limit on the server.
                </p>
                <p>
                  • <strong>Signed-in Google accounts</strong> sync conversations, projects, prompts, planner tasks, and memories to Firebase Firestore isolated by your user ID, and use backend databases/files for social, Creator Studio, community plugins, payments, and optional encrypted API key storage.
                </p>
                <p>
                  • Platform AI engine keys remain server-side; optional BYOK keys are proxied over HTTPS per request and encrypted at rest if saved while signed in.
                </p>
              </div>
            </div>
          )}

          {tab === 'account' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-bold">
                    {user ? user.displayName || 'Signed-In Account' : 'Local Guest Session'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                    {user?.email || 'Not signed in · Data stays on this device'} · Plan:{' '}
                    <span className="font-semibold text-[#2E7BFF] uppercase">{userTier}</span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-[#7E90B0] tabular-nums">
                    {conversationCount} conversations · {memoryCount} memories
                  </div>
                </div>
                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      onClose();
                    }}
                    className="h-10 px-4 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-red-500/40 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-center"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3">
                <button
                  type="button"
                  onClick={onExportAllData}
                  className="rounded-2xl border border-slate-200 dark:border-[#1B2745] hover:border-[#2E7BFF] p-4 text-left space-y-1.5 transition-colors"
                >
                  <Download className="w-5 h-5 text-[#2E7BFF]" />
                  <div className="text-sm font-semibold">Export All Personal Data (.json)</div>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                    Download your conversations, projects, saved answers, prompts, memories & settings in portable JSON.
                  </p>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTerms();
                }}
                className="text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
              >
                Review Terms of Service, Privacy Policy & Copyright Notice
              </button>
            </div>
          )}

          {tab === 'deletion' && (
            <div className="space-y-4">
              {wipeDone && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Your requested workspace data cleanup has completed cleanly.</span>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Delete All Saved Memories</div>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                    Permanently removes all {memoryCount} stored memory entries without affecting chats.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={memoryCount === 0}
                  onClick={onClearAllMemories}
                  className="h-10 px-4 rounded-xl border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-40 text-xs font-semibold whitespace-nowrap"
                >
                  Clear Memories
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Clear Local Browser Workspace</div>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                    Clears local preferences, Studio files, brainstorming boards, checklists, and guest chats on this device.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClearLocalData}
                  className="h-10 px-4 rounded-xl border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-semibold whitespace-nowrap"
                >
                  Erase Local Data
                </button>
              </div>

              <div className="rounded-2xl border border-red-500/35 bg-red-500/6 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-bold text-red-600 dark:text-red-400">
                      Workspace Data Deletion
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#B4C3DF] mt-0.5 leading-relaxed">
                      Deletes your currently synced conversations, memories, projects, saved prompts, planner tasks, and local workspace data{user ? ' from your cloud workspace and this browser' : ' from this browser'}. To also delete your Firebase Authentication account, saved server API key vault, or backend social/creator/billing records, remove keys in Settings and email <strong className="font-mono">apexnovagames.offic@gmail.com</strong>. Type <strong className="font-mono">DELETE</strong> below to confirm workspace wipe.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder='Type DELETE to confirm'
                    className="flex-1 h-10 px-3 rounded-xl border border-red-500/30 bg-white dark:bg-[#0B1224] text-sm font-mono focus:outline-none focus:border-red-500"
                  />
                  <button
                    type="button"
                    disabled={confirmText.trim().toUpperCase() !== 'DELETE' || wiping}
                    onClick={() => void handleConfirmWipe()}
                    className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    {wiping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                    <span>Delete All My Data</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'disclosures' && (
            <div className="space-y-4 text-xs sm:text-sm text-slate-700 dark:text-[#C5D2E8] leading-relaxed">
              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-4 space-y-2">
                <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  1. Transparent AI Nature & Simulated Empathy
                </h3>
                <p>
                  ApexNova AI is artificial intelligence software. While optional features such as warm conversational tone, adaptive tone mirroring, and customizable personas make collaboration feel natural and supportive, ApexNova AI does <strong>not</strong> possess consciousness, real human emotions, or personal lived experience.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-4 space-y-2">
                <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  2. Accuracy, Citations & Verification
                </h3>
                <p>
                  In Research Mode and ApexNova Research, answers are grounded against live Google Search sources with clickable citations. Even with advanced reasoning models, AI systems can occasionally make mistakes—always double-check critical code, financial calculations, medical questions, or legal decisions against primary sources and qualified human professionals.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-4 space-y-2">
                <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  3. Healthy Usage & Human Support
                </h3>
                <p>
                  ApexNova AI is designed to amplify your creativity, engineering, learning, and productivity—never to replace real human relationships or licensed professional care. You remain in complete control over memory, tone mirroring, notifications, and your personal data at all times.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
