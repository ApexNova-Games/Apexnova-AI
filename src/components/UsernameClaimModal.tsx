import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AtSign, CheckCircle2, Crown, Loader2, Sparkles, X, XCircle } from 'lucide-react';
import {
  checkUsernameAvailabilityApi,
  updateSocialProfileApi,
  type SocialProfilePayload,
} from '../lib/aiClient';
import { playUiSound } from '../lib/soundEffects';

interface UsernameClaimModalProps {
  open: boolean;
  idToken: string | null;
  profile: SocialProfilePayload | null;
  required?: boolean;
  onClose: () => void;
  onUpdated: (profile: SocialProfilePayload) => void;
}

export const UsernameClaimModal: React.FC<UsernameClaimModalProps> = ({
  open,
  idToken,
  profile,
  required = false,
  onClose,
  onUpdated,
}) => {
  const [username, setUsername] = useState(profile?.username || '');
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [statusNote, setStatusNote] = useState(profile?.statusNote || '');

  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<{
    available: boolean;
    normalized: string;
    reason?: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && profile) {
      setUsername(profile.username || '');
      setDisplayName(profile.displayName || '');
      setBio(profile.bio || '');
      setStatusNote(profile.statusNote || '');
      setError(null);
    }
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    const cleaned = username.trim().replace(/^@+/, '').toLowerCase();
    if (!cleaned) {
      setAvailability(null);
      return;
    }
    let cancelled = false;
    setChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailabilityApi(cleaned, idToken);
        if (!cancelled) setAvailability(res);
      } catch {
        if (!cancelled) setAvailability(null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, open, idToken]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken) return;
    setError(null);
    setSaving(true);
    try {
      const updated = await updateSocialProfileApi({
        idToken,
        username: username.trim() || undefined,
        displayName: displayName.trim() || undefined,
        bio: bio.trim(),
        statusNote: statusNote.trim(),
      });
      playUiSound('success');
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save username.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[115] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          onClick={() => {
            if (!required) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl overflow-hidden border border-indigo-400/35 bg-[#0A1026] text-white shadow-[0_24px_80px_rgba(99,102,241,0.45)]"
          >
            {/* Header */}
            <div className="relative p-5 bg-gradient-to-br from-[#2E7BFF]/30 via-[#6D4AFF]/30 to-[#9333EA]/30 border-b border-indigo-400/20">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] flex items-center justify-center shadow-lg">
                    <AtSign className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold tracking-tight flex items-center gap-1.5">
                      {profile?.username ? 'Edit Your @Username & Vibe' : 'Claim Your Unique @Username'}
                      {profile?.isOfficialFounder && (
                        <Crown className="w-4 h-4 text-amber-300" />
                      )}
                    </h2>
                    <p className="text-xs text-indigo-200/80 mt-0.5">
                      Friends can search you by @username or name to chat & call!
                    </p>
                  </div>
                </div>
                {!required && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 transition"
                    aria-label="Close modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              {/* Username Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                  Unique @Username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-indigo-400 font-bold">
                    @
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24))
                    }
                    placeholder="your_unique_handle"
                    required
                    className="w-full pl-8 pr-10 py-2.5 rounded-xl bg-white/5 border border-indigo-400/30 text-sm font-semibold text-white placeholder:text-indigo-300/40 focus:outline-none focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/30"
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    {checking ? (
                      <Loader2 className="w-4 h-4 text-indigo-300 animate-spin" />
                    ) : availability?.available ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : availability && !availability.available ? (
                      <XCircle className="w-4 h-4 text-rose-400" />
                    ) : null}
                  </div>
                </div>
                {availability && (
                  <p
                    className={`text-[11px] font-medium ${
                      availability.available ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {availability.available
                      ? `@${availability.normalized} is available and exclusively yours!`
                      : availability.reason}
                  </p>
                )}
              </div>

              {/* Main Display Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                  Main Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value.slice(0, 60))}
                  placeholder="How friends see your name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-indigo-400/25 text-sm text-white placeholder:text-indigo-300/40 focus:outline-none focus:border-[#6D4AFF]"
                />
              </div>

              {/* Status Note */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                  Live Status Note (like Instagram Notes)
                </label>
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value.slice(0, 90))}
                  placeholder="Building cool stuff on APEXNOVA ⚡"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-indigo-400/25 text-sm text-white placeholder:text-indigo-300/40 focus:outline-none focus:border-[#6D4AFF]"
                />
              </div>

              {/* Bio */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                  Short Bio
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value.slice(0, 220))}
                  placeholder="Creator, gamer, coder — say hi!"
                  className="w-full px-3.5 py-2 rounded-xl bg-white/5 border border-indigo-400/25 text-sm text-white placeholder:text-indigo-300/40 focus:outline-none focus:border-[#6D4AFF] resize-none"
                />
              </div>

              {error && (
                <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                {!required && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition"
                  >
                    Later
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving || (availability !== null && !availability.available)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-xs font-bold text-white shadow-[0_8px_24px_rgba(109,74,255,0.45)] hover:brightness-110 transition disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Save Unique @Username
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
