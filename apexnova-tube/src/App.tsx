import React, { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { Globe, KeyRound, Play, Tv } from 'lucide-react';
import { CreatorStudioHub, type StudioTab } from './components/CreatorStudioHub';
import { getApiBaseUrl, setRuntimeApiBaseUrl } from './lib/apiBase';

function parseRoute(pathname: string): {
  tab: StudioTab;
  watchId: string | null;
  channelHandle: string | null;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const lower = clean.toLowerCase();
  if (lower === '/upload' || lower === '/videos/upload' || lower === '/apexnova-tube/upload') {
    return { tab: 'upload', watchId: null, channelHandle: null };
  }
  if (lower === '/content' || lower === '/videos/content' || lower === '/apexnova-tube/content') {
    return { tab: 'content', watchId: null, channelHandle: null };
  }
  if (lower === '/dashboard' || lower === '/videos/dashboard' || lower === '/apexnova-tube/dashboard') {
    return { tab: 'dashboard', watchId: null, channelHandle: null };
  }
  if (lower === '/channels' || lower === '/apexnova-tube/channels') {
    return { tab: 'channels', watchId: null, channelHandle: null };
  }
  const ch = clean.match(/^\/(?:channel|c)\/@?([a-zA-Z0-9_.-]{2,48})$/i);
  if (ch) {
    return { tab: 'discover', watchId: null, channelHandle: ch[1] };
  }
  const vid = clean.match(/^\/(?:videos|watch|apexnova-tube)\/([a-zA-Z0-9_-]{3,80})$/i);
  if (vid) {
    return { tab: 'discover', watchId: vid[1], channelHandle: null };
  }
  return { tab: 'discover', watchId: null, channelHandle: null };
}

export default function App() {
  const initial = parseRoute(typeof window !== 'undefined' ? window.location.pathname : '/');
  const [studioOpen, setStudioOpen] = useState(true);
  const [tab, setTab] = useState<StudioTab>(initial.tab);
  const [watchId, setWatchId] = useState<string | null>(initial.watchId);
  const [channelHandle, setChannelHandle] = useState<string | null>(initial.channelHandle);
  const [idToken, setIdToken] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('apexnova_tube_auth_token') || null;
    } catch {
      return null;
    }
  });
  const [apiInput, setApiInput] = useState<string>(() => getApiBaseUrl() || '');
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [tokenDraft, setTokenDraft] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-[#040814] text-[#F4F7FC] flex flex-col items-center justify-center p-4">
        <div className="max-w-lg w-full rounded-2xl border border-[#1E2B4A] bg-[#0B1120] p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-[#2E7BFF] via-[#6D4AFF] to-[#EC4899] flex items-center justify-center shadow-lg">
            <Tv className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">ApexNova Tube</h1>
          <p className="text-xs text-[#9BB0D4] leading-relaxed">
            Your own APEXNOVA Creator Video Platform — chunked 150 MB uploads, drafts, replacement edits, and custom channels.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#7C3AED] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Open ApexNova Tube</span>
            </button>
            <button
              type="button"
              onClick={() => setTokenModalOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-[#1E2B4A] bg-[#0F172A] text-xs font-semibold text-[#C5D2E8] inline-flex items-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5 text-[#2E7BFF]" />
              <span>Backend / Sign-In</span>
            </button>
          </div>
        </div>

        {studioOpen && (
          <CreatorStudioHub
            open={studioOpen}
            onClose={() => setStudioOpen(false)}
            idToken={idToken}
            currentUid={null}
            currentEmail={null}
            currentDisplayName="APEXNOVA Creator"
            onRequireSignIn={() => setTokenModalOpen(true)}
            onUsePromptInChat={(promptText) => {
              navigator.clipboard?.writeText(promptText).catch(() => undefined);
              setToast('Prompt copied to clipboard!');
            }}
            initialWatchId={watchId}
            initialChannelHandle={channelHandle}
            initialTab={tab}
            onConsumedDeepLink={() => {
              setWatchId(null);
              setChannelHandle(null);
            }}
            onWatchChange={(vid) => setWatchId(vid)}
            onTabChange={(next) => setTab(next)}
            onChannelChange={(ch) => setChannelHandle(ch)}
            onNotify={(msg) => setToast(msg)}
          />
        )}

        {tokenModalOpen && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-md rounded-2xl border border-[#1E2B4A] bg-[#0B1120] p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold">
                <KeyRound className="w-4 h-4 text-[#2E7BFF]" />
                <span>ApexNova Tube Backend & Creator Token</span>
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-[#9BB0D4]">
                  ApexNova Backend URL (blank = same-origin /api)
                </label>
                <input
                  type="url"
                  value={apiInput}
                  onChange={(e) => setApiInput(e.target.value)}
                  placeholder="https://your-apexnova-server.example"
                  className="w-full px-3 py-2 rounded-xl border border-[#1E2B4A] bg-[#070B16] text-xs"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-[#9BB0D4]">
                  Creator Auth Bearer Token (optional for uploads & drafts)
                </label>
                <input
                  type="password"
                  value={tokenDraft}
                  onChange={(e) => setTokenDraft(e.target.value)}
                  placeholder="Paste your ApexNova auth token"
                  className="w-full px-3 py-2 rounded-xl border border-[#1E2B4A] bg-[#070B16] text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTokenModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#1E2B4A] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRuntimeApiBaseUrl(apiInput);
                    if (tokenDraft.trim()) {
                      try {
                        window.localStorage.setItem('apexnova_tube_auth_token', tokenDraft.trim());
                      } catch {
                        // ignore
                      }
                      setIdToken(tokenDraft.trim());
                    }
                    setTokenModalOpen(false);
                    setToast('ApexNova Tube settings saved!');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                >
                  Save Settings
                </button>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[80] px-4 py-2.5 rounded-xl bg-[#0F172A] border border-[#2E7BFF]/45 text-xs font-semibold text-white shadow-xl">
            {toast}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
